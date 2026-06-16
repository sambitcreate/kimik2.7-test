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

function drawRoundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function makeLabelTexture(width, height, draw) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = width * scale
  canvas.height = height * scale

  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.clearRect(0, 0, width, height)
  draw(ctx, width, height)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  return texture
}

function fitFontSize(ctx, text, maxWidth, maxSize, minSize, font) {
  let size = maxSize
  while (size > minSize) {
    ctx.font = font(size)
    if (ctx.measureText(text).width <= maxWidth) break
    size -= 1
  }
  return size
}

function drawTagPills(ctx, tags, centerX, centerY, maxWidth, fontSize = 19) {
  const visibleTags = tags.slice(0, 3).map((tag) => tag.toUpperCase())
  if (!visibleTags.length) return

  ctx.font = `800 ${fontSize}px Manrope, sans-serif`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'

  const gap = 12
  const paddingX = 22
  let pillWidths = visibleTags.map((tag) => Math.ceil(ctx.measureText(tag).width + paddingX * 2))
  let totalWidth = pillWidths.reduce((sum, width) => sum + width, 0) + gap * (pillWidths.length - 1)

  if (totalWidth > maxWidth) {
    const ratio = maxWidth / totalWidth
    pillWidths = pillWidths.map((width) => width * ratio)
    totalWidth = maxWidth
  }

  let x = centerX - totalWidth / 2
  visibleTags.forEach((tag, index) => {
    const width = pillWidths[index]
    const height = fontSize * 2.15

    ctx.fillStyle = 'rgba(5, 5, 7, 0.88)'
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
    ctx.lineWidth = 1.5
    drawRoundRect(ctx, x, centerY - height / 2, width, height, height / 2)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
    ctx.fillText(tag, x + width / 2, centerY + 1, Math.max(24, width - paddingX))
    x += width + gap
  })
}

function createTopTagsTexture(tags, compact = false) {
  return makeLabelTexture(760, 110, (ctx, width, height) => {
    drawTagPills(ctx, tags, width / 2, height / 2, width - 42, compact ? 17 : 19)
  })
}

function createTitleTexture(project, compact = false) {
  return makeLabelTexture(920, 150, (ctx, width, height) => {
    const title = truncateTitle(project.title, compact ? 18 : 26).toUpperCase()
    const titleFont = (size) => `800 ${size}px Syne, sans-serif`
    const fontSize = fitFontSize(ctx, title, width - 72, compact ? 34 : 42, compact ? 20 : 24, titleFont)
    const hasExtraTags = project.tags.length > 2

    ctx.font = titleFont(fontSize)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)'
    ctx.shadowBlur = 16
    ctx.fillText(title, width / 2, hasExtraTags ? height * 0.34 : height * 0.5, width - 72)

    ctx.shadowBlur = 0
    if (hasExtraTags) {
      drawTagPills(ctx, project.tags.slice(2), width / 2, height * 0.74, width - 92, compact ? 12 : 14)
    }
  })
}

function createFloatingLabelTexture(label) {
  return makeLabelTexture(620, 82, (ctx, width, height) => {
    ctx.font = '800 25px "Courier New", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'
    ctx.shadowBlur = 14
    ctx.fillText(label.toUpperCase(), width / 2, height / 2, width - 28)
  })
}

function createTexturePlane(texture, width, height, opacity = 1) {
  const geometry = new THREE.PlaneGeometry(width, height)
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.renderOrder = 3
  return mesh
}

/** Match reference gallery: 3 curved rows, columns expand with project count. */
function computeGalleryLayout(count) {
  const rows = 3
  const cols = Math.max(1, Math.ceil(count / rows))
  const density = Math.max(0, cols - 7)
  const cardScale = Math.max(0.72, 0.92 - density * 0.04)
  const cardWidth = 3.72 * cardScale
  const mediaWidth = 3 * cardScale
  const mediaHeight = 1.78 * cardScale
  const topLabelHeight = 0.5 * cardScale
  const titleLabelHeight = 0.66 * cardScale
  const cardHeight = mediaHeight + topLabelHeight + titleLabelHeight + 0.42 * cardScale

  return {
    rows,
    cols,
    cardWidth,
    cardHeight,
    mediaWidth,
    mediaHeight,
    topLabelHeight,
    titleLabelHeight,
    radius: 13.2 + Math.max(0, cols - 8) * 0.3,
    thetaSpan: Math.min(Math.PI * 0.66, Math.PI * (0.5 + cols * 0.016)),
    phiSpan: Math.PI / 5.9,
    frameOffsetY: (topLabelHeight - titleLabelHeight) * 0.45,
    topLabelY: mediaHeight / 2 + topLabelHeight * 0.62,
    titleLabelY: -mediaHeight / 2 - titleLabelHeight * 0.56,
    labelZ: 0.045,
  }
}

function getCameraFov(width, height = window.innerHeight) {
  if (width < 640) return 92
  if (width < 920) return 84
  if (width / height > 1.45) return 76
  return 72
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

  const { newYork, newDelhi } = useLiveClock()
  const { showHint, dismissHint } = useFirstVisitHint()

  const sceneRef = useRef(null)
  const cameraRef = useRef(null)
  const rendererRef = useRef(null)
  const cardGroupRef = useRef(null)
  const cardsRef = useRef([])
  const floatingRefs = useRef([])
  const raycasterRef = useRef(null)
  const mouseRef = useRef(null)
  const targetRotationRef = useRef(0)
  const currentRotationRef = useRef(0)
  const isDraggingRef = useRef(false)
  const lastPointerXRef = useRef(0)
  const pointerDownXRef = useRef(0)
  const pointerDownYRef = useRef(0)
  const hoveredCardRef = useRef(null)
  const detailOpenRef = useRef(false)
  const detailProjectRef = useRef(detailProject)
  const contactOpenRef = useRef(contactOpen)
  const filterOpenRef = useRef(filterOpen)
  const activeNavRef = useRef(activeNav)
  const viewModeRef = useRef(viewMode)
  const filterInitializedRef = useRef(false)
  const reducedMotionRef = useRef(false)

  const filteredProjects = useMemo(
    () => projects.filter((p) => !activeFilter || p.tags.includes(activeFilter)),
    [activeFilter]
  )
  const filteredProjectsRef = useRef(filteredProjects)

  if (raycasterRef.current === null) {
    raycasterRef.current = new THREE.Raycaster()
  }

  if (mouseRef.current === null) {
    mouseRef.current = new THREE.Vector2(-999, -999)
  }

  const matchCount = filteredProjects.length

  useEffect(() => {
    detailOpenRef.current = !!detailProject
    detailProjectRef.current = detailProject
    contactOpenRef.current = contactOpen
    filterOpenRef.current = filterOpen
    filteredProjectsRef.current = filteredProjects
  }, [contactOpen, detailProject, filterOpen, filteredProjects])

  useEffect(() => {
    activeNavRef.current = activeNav
    viewModeRef.current = viewMode
  }, [activeNav, viewMode])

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
    const currentProject = detailProjectRef.current
    const currentProjects = filteredProjectsRef.current
    if (!currentProject || !currentProjects.length) return
    const idx = currentProjects.findIndex((p) => p.id === currentProject.id)
    if (idx === -1) return
    const next = (idx + dir + currentProjects.length) % currentProjects.length
    setDetailProject(currentProjects[next])
  }, [])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') {
        if (contactOpenRef.current) setContactOpen(false)
        else if (detailProjectRef.current) setDetailProject(null)
        else if (filterOpenRef.current) setFilterOpen(false)
        return
      }
      if (!detailProjectRef.current) return
      if (e.key === 'ArrowLeft') navigateDetail(-1)
      if (e.key === 'ArrowRight') navigateDetail(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigateDetail])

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
    const compactScene = w < 640

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x050507)
    scene.fog = new THREE.FogExp2(0x050507, 0.011)
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(getCameraFov(w, h), w / h, 0.1, 100)
    camera.position.set(0, 0, 0)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(w, h)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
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
      mediaWidth,
      mediaHeight,
      topLabelHeight,
      titleLabelHeight,
      radius,
      thetaSpan,
      phiSpan,
      frameOffsetY,
      topLabelY,
      titleLabelY,
      labelZ,
    } = layout

    const mediaGeometry = createRoundedPlaneGeometry(mediaWidth, mediaHeight, 0.18 * (mediaWidth / 2.82), 12)
    const frameGeometry = createRoundedPlaneGeometry(cardWidth, cardHeight, 0.2 * (cardWidth / 3.2), 14)
    const frameMaterial = new THREE.MeshBasicMaterial({
      color: 0x050507,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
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
      texture.colorSpace = THREE.SRGBColorSpace
      texture.minFilter = THREE.LinearFilter
      texture.magFilter = THREE.LinearFilter

      const material = new THREE.MeshStandardMaterial({
        map: texture,
        color: 0xffffff,
        roughness: 0.45,
        metalness: 0.04,
        transparent: true,
      })

      const mesh = new THREE.Mesh(mediaGeometry, material)
      mesh.castShadow = true
      mesh.receiveShadow = true

      const frame = new THREE.Mesh(frameGeometry, frameMaterial.clone())
      frame.position.set(0, frameOffsetY, -0.035)
      frame.renderOrder = -1
      mesh.add(frame)

      const topTagsTexture = createTopTagsTexture(project.tags.slice(0, 2), compactScene)
      topTagsTexture.anisotropy = renderer.capabilities.getMaxAnisotropy()
      const topTagsMesh = createTexturePlane(topTagsTexture, cardWidth * (compactScene ? 0.62 : 0.78), topLabelHeight, 0.98)
      topTagsMesh.position.set(0, topLabelY, labelZ)
      mesh.add(topTagsMesh)

      const titleTexture = createTitleTexture(project, compactScene)
      titleTexture.anisotropy = renderer.capabilities.getMaxAnisotropy()
      const titleMesh = createTexturePlane(titleTexture, cardWidth * (compactScene ? 0.7 : 0.9), titleLabelHeight, 0.98)
      titleMesh.position.set(0, titleLabelY, labelZ)
      mesh.add(titleMesh)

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

      const labelTexture = createFloatingLabelTexture(label)
      labelTexture.anisotropy = renderer.capabilities.getMaxAnisotropy()
      const labelWidth = Math.max(1, Math.min(2.3, label.length * 0.15))
      const labelMesh = createTexturePlane(labelTexture, labelWidth, 0.28, 0.6)
      labelMesh.position.set(x, y, z)
      labelMesh.lookAt(0, 0, 0)
      labelMesh.rotation.z += Math.sin(i * 1.7) * 0.08
      cardGroup.add(labelMesh)

      labelMeshes.push(labelMesh)
    })
    floatingRefs.current = labelMeshes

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
        if ((isCanvas || isOverlay) && hoveredCardRef.current && !detailOpenRef.current && activeNavRef.current === 'work' && viewModeRef.current === 'sphere') {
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
      if (dx < 8 && dy < 8 && hoveredCardRef.current && !detailOpenRef.current && activeNavRef.current === 'work' && viewModeRef.current === 'sphere') {
        setDetailProject(hoveredCardRef.current.userData.project)
      }
    }

    function onResize() {
      const w2 = container.clientWidth
      const h2 = container.clientHeight
      camera.aspect = w2 / h2
      camera.fov = getCameraFov(w2, h2)
      camera.updateProjectionMatrix()
      renderer.setSize(w2, h2)
    }

    window.addEventListener('mousemove', onWindowSceneMouseMove)
    container.addEventListener('mousedown', onPointerDown)
    window.addEventListener('mouseup', onPointerUp)
    container.addEventListener('wheel', onWheel, { passive: true })
    container.addEventListener('touchstart', onTouchStart, { passive: true })
    container.addEventListener('touchmove', onTouchMove, { passive: true })
    container.addEventListener('touchend', onTouchEnd, { passive: true })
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
            <div><span className="dot" /> NEW YORK, US <span className="time">{newYork.time} {newYork.offset}</span></div>
            <div>NEW DELHI, IN <span className="time">{newDelhi.time} {newDelhi.offset}</span></div>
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

      {toast && <output className="toast">{toast}</output>}

      <div className={`hint ${showHint ? 'mobile-hint' : ''}`}>
        {showHint ? 'Swipe to explore · Tap a card' : 'Drag or scroll to explore · Click to open'}
      </div>

      <div ref={mountRef} className={`canvas-mount ${activeNav !== 'work' ? 'dimmed' : ''}`} />
      <div ref={tagsRef} id="tags-layer" className={activeNav !== 'work' || viewMode === 'list' ? 'hidden' : ''} />
    </div>
  )
}

export default App
