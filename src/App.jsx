import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import gsap from 'gsap'
import { projects, allTags, floatingLabels } from './data/projects'
import { useLiveClock } from './hooks/useLiveClock'
import { useFirstVisitHint } from './hooks/useFirstVisitHint'
import ContactModal from './components/ContactModal'
import DetailPanel from './components/DetailPanel'
import FilterMenu from './components/FilterMenu'
import AboutPanel from './components/AboutPanel'
import CareersPanel from './components/CareersPanel'
import ListView from './components/ListView'
import './App.css'

function createRoundedPlaneGeometry(width, height, radius, segments = 8) {
  const shape = new THREE.Shape()
  const x = -width / 2
  const y = -height / 2

  shape.moveTo(x + radius, y)
  shape.lineTo(x + width - radius, y)
  shape.quadraticCurveTo(x + width, y, x + width, y + radius)
  shape.lineTo(x + width, y + height - radius)
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  shape.lineTo(x + radius, y + height)
  shape.quadraticCurveTo(x, y + height, x, y + height - radius)
  shape.lineTo(x, y + radius)
  shape.quadraticCurveTo(x, y, x + radius, y)

  return new THREE.ShapeGeometry(shape, segments)
}

function getCardMesh(object) {
  let current = object
  while (current) {
    if (current.userData?.originalPos) return current
    current = current.parent
  }
  return null
}

function truncateTitle(title, max = 18) {
  if (title.length <= max) return title
  return `${title.slice(0, max - 1).trim()}…`
}

/** Match reference gallery: 3 curved rows, columns expand with project count. */
function computeGalleryLayout(count) {
  const rows = 3
  const cols = Math.max(1, Math.ceil(count / rows))
  const density = Math.max(cols / 4, rows / 3)
  const cardScale = Math.min(1, 1.08 / Math.sqrt(density))

  return {
    rows,
    cols,
    cardWidth: 2.4 * cardScale,
    cardHeight: 3.2 * cardScale,
    radius: 13 + Math.max(0, cols - 4) * 0.55,
    thetaSpan: Math.PI * (1.35 + Math.max(0, cols - 4) * 0.22),
    phiSpan: Math.PI / 4.2,
    tagOffsetY: 1.55 * cardScale + 0.35,
    titleOffsetY: -(1.55 * cardScale + 0.55),
  }
}

function App() {
  const mountRef = useRef(null)
  const tagsRef = useRef(null)
  const cursorRef = useRef(null)
  const cursorLabelRef = useRef(null)
  const listViewRef = useRef(null)
  const audioCtxRef = useRef(null)
  const oscillatorsRef = useRef([])

  const [activeFilter, setActiveFilter] = useState(null)
  const [detailProject, setDetailProject] = useState(null)
  const [soundOn, setSoundOn] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadProgress, setLoadProgress] = useState(0)
  const [loaderHidden, setLoaderHidden] = useState(false)
  const [activeNav, setActiveNav] = useState('work')
  const [viewMode, setViewMode] = useState('sphere')
  const [contactOpen, setContactOpen] = useState(false)
  const [toast, setToast] = useState(null)

  const { london, auckland } = useLiveClock()
  const { showHint, dismissHint } = useFirstVisitHint()

  const sceneRef = useRef(null)
  const cameraRef = useRef(null)
  const rendererRef = useRef(null)
  const cardGroupRef = useRef(null)
  const cardsRef = useRef([])
  const floatingRefs = useRef([])
  const raycasterRef = useRef(new THREE.Raycaster())
  const mouseRef = useRef(new THREE.Vector2(-999, -999))
  const targetRotationRef = useRef(0)
  const currentRotationRef = useRef(0)
  const isDraggingRef = useRef(false)
  const lastPointerXRef = useRef(0)
  const pointerDownXRef = useRef(0)
  const pointerDownYRef = useRef(0)
  const hoveredCardRef = useRef(null)
  const detailOpenRef = useRef(false)
  const filterInitializedRef = useRef(false)
  const reducedMotionRef = useRef(false)

  const filteredProjects = useMemo(
    () => projects.filter((p) => !activeFilter || p.tags.includes(activeFilter)),
    [activeFilter]
  )

  const matchCount = filteredProjects.length

  useEffect(() => {
    detailOpenRef.current = !!detailProject
  }, [detailProject])

  useEffect(() => {
    reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])

  useEffect(() => {
    if (!loading && !loaderHidden) {
      const t = setTimeout(() => setLoaderHidden(true), 400)
      return () => clearTimeout(t)
    }
  }, [loading, loaderHidden])

  useEffect(() => {
    const canvas = mountRef.current
    const list = listViewRef.current
    if (!canvas) return

    if (viewMode === 'list') {
      gsap.to(canvas, { opacity: 0, duration: 0.4, ease: 'power2.out', pointerEvents: 'none' })
      if (list) gsap.fromTo(list, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' })
    } else {
      gsap.to(canvas, { opacity: activeNav === 'work' ? 1 : 0.3, duration: 0.4, ease: 'power2.out', pointerEvents: 'auto' })
      if (list) gsap.to(list, { opacity: 0, duration: 0.3, ease: 'power2.out' })
    }
  }, [viewMode, activeNav])

  const startAmbient = useCallback(() => {
    if (audioCtxRef.current) return
    const ctx = new AudioContext()
    audioCtxRef.current = ctx
    const freqs = [55, 82.5, 110]
    oscillatorsRef.current = freqs.map((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.value = 0.012 / (i + 1)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      return { osc, gain }
    })
  }, [])

  const stopAmbient = useCallback(() => {
    oscillatorsRef.current.forEach(({ osc, gain }) => {
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtxRef.current.currentTime + 0.3)
      setTimeout(() => osc.stop(), 350)
    })
    oscillatorsRef.current = []
    if (audioCtxRef.current) {
      audioCtxRef.current.close()
      audioCtxRef.current = null
    }
  }, [])

  useEffect(() => {
    if (soundOn) startAmbient()
    else stopAmbient()
    return () => stopAmbient()
  }, [soundOn, startAmbient, stopAmbient])

  const toggleSound = () => setSoundOn((s) => !s)

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2800)
  }

  const handleCaseStudy = (project) => {
    if (project.link && project.link !== '#') {
      window.open(project.link, '_blank', 'noopener')
    } else {
      showToast('Case study coming soon')
    }
  }

  const navigateDetail = useCallback((dir) => {
    if (!detailProject) return
    const idx = filteredProjects.findIndex((p) => p.id === detailProject.id)
    if (idx === -1) return
    const next = (idx + dir + filteredProjects.length) % filteredProjects.length
    setDetailProject(filteredProjects[next])
  }, [detailProject, filteredProjects])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') {
        if (contactOpen) setContactOpen(false)
        else if (detailProject) setDetailProject(null)
        else if (filterOpen) setFilterOpen(false)
        return
      }
      if (!detailProject) return
      if (e.key === 'ArrowLeft') navigateDetail(-1)
      if (e.key === 'ArrowRight') navigateDetail(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [contactOpen, detailProject, filterOpen, navigateDetail])

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (coarse || reduced) return

    function onWindowMouseMove(e) {
      if (cursorRef.current) {
        cursorRef.current.style.left = `${e.clientX}px`
        cursorRef.current.style.top = `${e.clientY}px`
      }
      if (cursorLabelRef.current) {
        cursorLabelRef.current.style.left = `${e.clientX}px`
        cursorLabelRef.current.style.top = `${e.clientY}px`
      }
    }

    window.addEventListener('mousemove', onWindowMouseMove, { passive: true })
    return () => window.removeEventListener('mousemove', onWindowMouseMove)
  }, [])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const w = container.clientWidth
    const h = container.clientHeight

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x050507)
    scene.fog = new THREE.FogExp2(0x050507, 0.011)
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 100)
    camera.position.set(0, 0, 0)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(w, h)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    scene.add(new THREE.AmbientLight(0xffffff, 0.35))

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.65)
    keyLight.position.set(0, 6, 10)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    scene.add(keyLight)

    const fillLight = new THREE.PointLight(0x4455ff, 0.25)
    fillLight.position.set(-10, 4, 6)
    scene.add(fillLight)

    const rimLight = new THREE.PointLight(0xff8866, 0.12)
    rimLight.position.set(10, -4, -6)
    scene.add(rimLight)

    const cardGroup = new THREE.Group()
    scene.add(cardGroup)
    cardGroupRef.current = cardGroup

    const layout = computeGalleryLayout(projects.length)
    const {
      rows,
      cols,
      cardWidth,
      cardHeight,
      radius,
      thetaSpan,
      phiSpan,
      tagOffsetY,
      titleOffsetY,
    } = layout

    const geometry = createRoundedPlaneGeometry(cardWidth, cardHeight, 0.22 * (cardWidth / 2.4), 12)
    const backingMaterial = new THREE.MeshBasicMaterial({
      color: 0x0a0a0c,
      transparent: true,
      opacity: 0.95,
    })

    const textureLoader = new THREE.TextureLoader()
    const cardMeshes = []
    let loaded = 0
    const skipStagger = reducedMotionRef.current

    projects.forEach((project, i) => {
      const onLoad = () => {
        loaded++
        setLoadProgress(loaded)
        if (loaded === projects.length) setLoading(false)
      }

      const texture = textureLoader.load(project.thumb, onLoad, undefined, onLoad)
      texture.minFilter = THREE.LinearFilter
      texture.magFilter = THREE.LinearFilter

      const material = new THREE.MeshStandardMaterial({
        map: texture,
        color: 0xffffff,
        roughness: 0.45,
        metalness: 0.04,
        transparent: true,
      })

      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = true
      mesh.receiveShadow = true

      const backing = new THREE.Mesh(geometry, backingMaterial.clone())
      backing.scale.set(1.05, 1.05, 1.05)
      backing.position.z = 0.06
      mesh.add(backing)

      const row = Math.floor(i / cols)
      const col = i % cols

      const theta = cols === 1
        ? 0
        : -thetaSpan / 2 + (col / (cols - 1)) * thetaSpan
      const phi = rows === 1
        ? 0
        : -phiSpan / 2 + (row / (rows - 1)) * phiSpan

      const x = radius * Math.cos(phi) * Math.sin(theta)
      const y = radius * Math.sin(phi)
      const z = -radius * Math.cos(phi) * Math.cos(theta)

      mesh.position.set(x, y, z)
      mesh.lookAt(0, 0, 0)

      mesh.userData = {
        project,
        index: i,
        originalPos: mesh.position.clone(),
      }

      cardGroup.add(mesh)
      cardMeshes.push(mesh)

      const tagsOverlay = document.createElement('div')
      tagsOverlay.className = 'card-overlay card-overlay-tags'
      tagsOverlay.innerHTML = `
        <div class="card-tags-row">${project.tags.slice(0, 2).map((t) => `<span class="tag-pill">${t}</span>`).join('')}</div>
      `
      tagsRef.current?.appendChild(tagsOverlay)

      const titleOverlay = document.createElement('div')
      titleOverlay.className = 'card-overlay card-overlay-title'
      titleOverlay.innerHTML = `
        <div class="card-title">${truncateTitle(project.title)}</div>
        ${project.tags.length > 2 ? `<div class="card-tags-row card-tags-below">${project.tags.slice(2).map((t) => `<span class="tag-pill tag-pill-muted">${t}</span>`).join('')}</div>` : ''}
      `
      tagsRef.current?.appendChild(titleOverlay)

      mesh.userData.tagsOverlayEl = tagsOverlay
      mesh.userData.titleOverlayEl = titleOverlay

      if (skipStagger) {
        mesh.scale.set(1, 1, 1)
      } else {
        mesh.scale.set(0.001, 0.001, 0.001)
        gsap.to(mesh.scale, {
          x: 1,
          y: 1,
          z: 1,
          duration: 1,
          delay: 0.4 + i * 0.04,
          ease: 'power3.out',
        })
      }
    })

    cardsRef.current = cardMeshes

    const labelMeshes = []
    floatingLabels.forEach((label, i) => {
      const denom = Math.max(floatingLabels.length - 1, 1)
      const theta = -thetaSpan / 2 + (i / denom) * thetaSpan * 1.18 + 0.15
      const phi = (Math.sin(i * 2.1) * 0.5) * phiSpan * 1.3
      const r = radius * 1.08

      const x = r * Math.cos(phi) * Math.sin(theta)
      const y = r * Math.sin(phi)
      const z = -r * Math.cos(phi) * Math.cos(theta)

      const labelEl = document.createElement('div')
      labelEl.className = 'floating-label'
      labelEl.textContent = label
      tagsRef.current?.appendChild(labelEl)

      labelMeshes.push({ el: labelEl, pos: new THREE.Vector3(x, y, z) })
    })
    floatingRefs.current = labelMeshes

    const worldPos = new THREE.Vector3()
    const worldQuat = new THREE.Quaternion()

    function placeOverlay(mesh, offsetY, el) {
      mesh.getWorldPosition(worldPos)
      mesh.getWorldQuaternion(worldQuat)

      const offset = new THREE.Vector3(0, offsetY, 0.08).applyQuaternion(worldQuat)
      const projected = worldPos.clone().add(offset)
      projected.project(camera)

      const x = (projected.x * 0.5 + 0.5) * window.innerWidth
      const y = (-projected.y * 0.5 + 0.5) * window.innerHeight

      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
      el.classList.add('visible')

      const inFront = projected.z < 1
      const dist = worldPos.distanceTo(camera.position)
      const opacity = inFront ? Math.max(0.2, Math.min(1, 1 - (dist - 10) / 8)) : 0
      el.style.opacity = hoveredCardRef.current === mesh ? 1 : opacity
    }

    function projectOverlays() {
      cardMeshes.forEach((mesh) => {
        if (!mesh.visible) {
          mesh.userData.tagsOverlayEl?.classList.remove('visible')
          mesh.userData.titleOverlayEl?.classList.remove('visible')
          return
        }

        placeOverlay(mesh, tagOffsetY, mesh.userData.tagsOverlayEl)
        placeOverlay(mesh, titleOffsetY, mesh.userData.titleOverlayEl)
      })

      labelMeshes.forEach(({ el, pos }) => {
        const p = pos.clone().applyMatrix4(cardGroup.matrixWorld)
        p.project(camera)
        const x = (p.x * 0.5 + 0.5) * window.innerWidth
        const y = (-p.y * 0.5 + 0.5) * window.innerHeight
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
        el.style.opacity = p.z < 1 ? 0.65 : 0
      })
    }

    let frameId = 0

    function animate() {
      frameId = requestAnimationFrame(animate)

      currentRotationRef.current += (targetRotationRef.current - currentRotationRef.current) * 0.07
      cardGroup.rotation.y = currentRotationRef.current

      raycasterRef.current.setFromCamera(mouseRef.current, camera)
      const intersects = raycasterRef.current.intersectObjects(
        cardMeshes.filter((c) => c.visible),
        false
      )

      if (intersects.length > 0 && !detailOpenRef.current) {
        const hit = getCardMesh(intersects[0].object)
        if (!hit) {
          if (hoveredCardRef.current) {
            resetCard(hoveredCardRef.current)
            hoveredCardRef.current = null
            cursorRef.current?.classList.remove('hover')
            cursorLabelRef.current?.classList.remove('active')
          }
        } else if (hoveredCardRef.current !== hit) {
          if (hoveredCardRef.current) resetCard(hoveredCardRef.current)
          hoveredCardRef.current = hit
          cursorRef.current?.classList.add('hover')
          cursorLabelRef.current?.classList.add('active')
          gsap.to(hit.scale, { x: 1.08, y: 1.08, z: 1.08, duration: 0.45, ease: 'power2.out' })

          const dir = hit.position.clone().normalize()
          gsap.to(hit.position, {
            x: hit.userData.originalPos.x + dir.x * 0.55,
            y: hit.userData.originalPos.y + dir.y * 0.55,
            z: hit.userData.originalPos.z + dir.z * 0.55,
            duration: 0.45,
            ease: 'power2.out',
          })
        }
      } else if (hoveredCardRef.current) {
        resetCard(hoveredCardRef.current)
        hoveredCardRef.current = null
        cursorRef.current?.classList.remove('hover')
        cursorLabelRef.current?.classList.remove('active')
      }

      projectOverlays()
      renderer.render(scene, camera)
    }

    function resetCard(mesh) {
      if (!mesh?.userData?.originalPos) return
      gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.35, ease: 'power2.out' })
      gsap.to(mesh.position, {
        x: mesh.userData.originalPos.x,
        y: mesh.userData.originalPos.y,
        z: mesh.userData.originalPos.z,
        duration: 0.35,
        ease: 'power2.out',
      })
    }

    animate()

    function updateRaycastMouse(e) {
      const rect = container.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const overCanvas = mx >= 0 && my >= 0 && mx <= rect.width && my <= rect.height

      if (!overCanvas) {
        mouseRef.current.set(-999, -999)
        return
      }

      mouseRef.current.x = (mx / rect.width) * 2 - 1
      mouseRef.current.y = -(my / rect.height) * 2 + 1
    }

    function onPointerDown(e) {
      isDraggingRef.current = true
      lastPointerXRef.current = e.clientX
      pointerDownXRef.current = e.clientX
      pointerDownYRef.current = e.clientY
      dismissHint()
    }

    function onWindowSceneMouseMove(e) {
      updateRaycastMouse(e)
      if (!isDraggingRef.current) return
      const delta = (e.clientX - lastPointerXRef.current) * 0.004
      targetRotationRef.current -= delta
      lastPointerXRef.current = e.clientX
    }

    function onPointerUp(e) {
      isDraggingRef.current = false
      const dx = Math.abs(e.clientX - pointerDownXRef.current)
      const dy = Math.abs(e.clientY - pointerDownYRef.current)
      if (dx < 8 && dy < 8) {
        const target = e.target
        const isCanvas = target.tagName === 'CANVAS'
        const isOverlay = target.closest('#tags-layer')
        if ((isCanvas || isOverlay) && hoveredCardRef.current && !detailOpenRef.current && activeNav === 'work' && viewMode === 'sphere') {
          setDetailProject(hoveredCardRef.current.userData.project)
        }
      }
    }

    function onWheel(e) {
      targetRotationRef.current += e.deltaY * 0.0008
    }

    function onTouchStart(e) {
      if (e.touches.length !== 1) return
      isDraggingRef.current = true
      lastPointerXRef.current = e.touches[0].clientX
      pointerDownXRef.current = e.touches[0].clientX
      pointerDownYRef.current = e.touches[0].clientY
      dismissHint()
    }

    function onTouchMove(e) {
      if (!isDraggingRef.current || e.touches.length !== 1) return
      const delta = (e.touches[0].clientX - lastPointerXRef.current) * 0.006
      targetRotationRef.current -= delta
      lastPointerXRef.current = e.touches[0].clientX
    }

    function onTouchEnd(e) {
      isDraggingRef.current = false
      const touch = e.changedTouches[0]
      const dx = Math.abs(touch.clientX - pointerDownXRef.current)
      const dy = Math.abs(touch.clientY - pointerDownYRef.current)
      if (dx < 8 && dy < 8 && hoveredCardRef.current && !detailOpenRef.current && activeNav === 'work' && viewMode === 'sphere') {
        setDetailProject(hoveredCardRef.current.userData.project)
      }
    }

    function onResize() {
      const w2 = container.clientWidth
      const h2 = container.clientHeight
      camera.aspect = w2 / h2
      camera.updateProjectionMatrix()
      renderer.setSize(w2, h2)
    }

    window.addEventListener('mousemove', onWindowSceneMouseMove)
    container.addEventListener('mousedown', onPointerDown)
    window.addEventListener('mouseup', onPointerUp)
    container.addEventListener('wheel', onWheel, { passive: true })
    container.addEventListener('touchstart', onTouchStart, { passive: true })
    container.addEventListener('touchmove', onTouchMove, { passive: true })
    container.addEventListener('touchend', onTouchEnd)
    window.addEventListener('resize', onResize)

    const tagsLayer = tagsRef.current

    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener('mousemove', onWindowSceneMouseMove)
      container.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('mouseup', onPointerUp)
      container.removeEventListener('wheel', onWheel)
      container.removeEventListener('touchstart', onTouchStart)
      container.removeEventListener('touchmove', onTouchMove)
      container.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('resize', onResize)
      if (tagsLayer) tagsLayer.innerHTML = ''
      cardsRef.current = []
      floatingRefs.current = []
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [dismissHint])

  useEffect(() => {
    const cards = cardsRef.current
    if (!cards.length) return

    if (!filterInitializedRef.current) {
      filterInitializedRef.current = true
      return
    }

    cards.forEach((mesh) => {
      const match = !activeFilter || mesh.userData.project.tags.includes(activeFilter)
      if (match) {
        mesh.visible = true
        gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.7, ease: 'power3.out' })
        gsap.to(mesh.material, { opacity: 1, duration: 0.4 })
      } else {
        gsap.to(mesh.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.5, ease: 'power3.in' })
        gsap.to(mesh.material, { opacity: 0, duration: 0.35, onComplete: () => { mesh.visible = false } })
      }
    })

    gsap.to(targetRotationRef, { current: 0, duration: 0.9, ease: 'power3.out' })
  }, [activeFilter])

  const toggleFilter = (tag) => {
    setActiveFilter((prev) => (prev === tag ? null : tag))
  }

  const detailIndex = detailProject
    ? filteredProjects.findIndex((p) => p.id === detailProject.id)
    : -1

  const handleNav = (section) => {
    setActiveNav(section)
    if (section !== 'work') {
      setDetailProject(null)
      setViewMode('sphere')
    }
  }

  return (
    <div className="app">
      <div className={`loader ${loaderHidden ? 'hidden' : ''}`} aria-hidden={loaderHidden}>
        <span className="loader-text">
          {loading ? `Loading ${loadProgress}/${projects.length}` : 'Ready'}
        </span>
      </div>

      <div className="custom-cursor" ref={cursorRef} />
      <div className="custom-cursor-label" ref={cursorLabelRef}>View</div>

      <header className="top-bar">
        <div className="top-left">
          <div className="logo-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C7.58 2 4 5.58 4 10c0 4.42 5.33 11.17 7.03 13.28.52.66 1.42.66 1.94 0C14.67 21.17 20 14.42 20 10c0-4.42-3.58-8-8-8zm0 11c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z"/>
            </svg>
          </div>
          <button
            type="button"
            className={`sound-status ${soundOn ? 'active' : ''}`}
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
          >
            <span className="sound-bars"><i /><i /><i /><i /><i /></span>
            <span>SOUND [{soundOn ? 'ON' : 'OFF'}]</span>
          </button>
        </div>

        <div className="top-center">
          <div className="marquee">
            {[...Array(4)].map((_, i) => (
              <span key={i} className="marquee-item">KIMI K2.7 FAST · KIMI K2.7 FAST · KIMI K2.7 FAST ·</span>
            ))}
          </div>
        </div>

        <div className="top-right">
          <div className="location-time">
            <div><span className="dot" /> LONDON, UK <span className="time">{london} GMT+1</span></div>
            <div>AUCKLAND, NZ <span className="time">{auckland} GMT+12</span></div>
          </div>
          <button type="button" className="btn-cta" onClick={() => setContactOpen(true)}>Let&apos;s Talk</button>
        </div>
      </header>

      <nav className="bottom-bar">
        <div className="bottom-left">
          <button
            type="button"
            className={`icon-btn ${viewMode === 'sphere' ? 'active' : ''}`}
            onClick={() => { setViewMode('sphere'); setActiveNav('work') }}
            aria-label="Sphere view"
            aria-pressed={viewMode === 'sphere'}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          </button>
          <button
            type="button"
            className={`icon-btn ${viewMode === 'list' ? 'active' : ''}`}
            onClick={() => { setViewMode('list'); setActiveNav('work') }}
            aria-label="List view"
            aria-pressed={viewMode === 'list'}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="4" y1="7" x2="20" y2="7" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="17" x2="20" y2="17" />
            </svg>
          </button>
        </div>

        <div className="nav-pills">
          {['work', 'about', 'careers'].map((section) => (
            <button
              key={section}
              type="button"
              className={`nav-pill ${activeNav === section ? 'active' : ''}`}
              onClick={() => handleNav(section)}
            >
              {section}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`filter-btn ${activeFilter ? 'has-filter' : ''}`}
          onClick={() => setFilterOpen((o) => !o)}
          aria-expanded={filterOpen}
        >
          Filter
          {activeFilter && <span className="filter-badge">1</span>}
        </button>
      </nav>

      <FilterMenu
        open={filterOpen}
        allTags={allTags}
        activeFilter={activeFilter}
        onToggle={toggleFilter}
        onClear={() => setActiveFilter(null)}
        matchCount={matchCount}
      />

      {activeNav === 'about' && <AboutPanel />}
      {activeNav === 'careers' && <CareersPanel />}

      {viewMode === 'list' && activeNav === 'work' && (
        <ListView
          projects={filteredProjects}
          activeFilter={activeFilter}
          onSelect={setDetailProject}
        />
      )}

      <DetailPanel
        project={detailProject}
        index={detailIndex}
        total={filteredProjects.length}
        onClose={() => setDetailProject(null)}
        onPrev={() => navigateDetail(-1)}
        onNext={() => navigateDetail(1)}
        onCaseStudy={handleCaseStudy}
      />

      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} />

      {toast && <div className="toast" role="status">{toast}</div>}

      <div className={`hint ${showHint ? 'mobile-hint' : ''}`}>
        {showHint ? 'Swipe to explore · Tap a card' : 'Drag or scroll to explore · Click to open'}
      </div>

      <div ref={mountRef} className={`canvas-mount ${activeNav !== 'work' ? 'dimmed' : ''}`} />
      <div ref={tagsRef} id="tags-layer" className={activeNav !== 'work' || viewMode === 'list' ? 'hidden' : ''} />
    </div>
  )
}

export default App
