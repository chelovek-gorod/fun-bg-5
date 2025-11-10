const canvas = document.createElement('canvas')
const context = canvas.getContext("2d")
document.body.append(canvas)

canvas.style.display = 'block'
canvas.style.position = 'absolute'
canvas.style.top = '0'
canvas.style.left = '0'
canvas.style.width = '100vw'
canvas.style.height = '100vh'
canvas.style.backgroundColor = '#1e2a3c'

////////////////////////////////////

const storedConfig = localStorage.getItem('config')
const config = storedConfig ? JSON.parse(storedConfig) : null

////////////////////////////////////

let sizeIndex = -1
const SIZES = []
const SIZES_DATA = {
    0:  1024,
    2:  512,
    4:  256,
    6:  128,
    8:  64,
    10: 32,
    12: 16,
    14: 8,
    16: 4,
    18: 2,
    20: 1
}
for (const [size, count] of Object.entries(SIZES_DATA)) {
    for (let i = 0; i < count; i++) {
        SIZES.push(Number(size))
    }
}
// Эффективное перемешивание Fisher-Yates
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const temp = array[i]
        array[i] = array[j]
        array[j] = temp
    }
    return array
}
shuffleArray(SIZES)

// cursor
const HOVER_BRIGHTNESS_SPEED_RATE = 3
const ACTION_RADIUS_RATE = 0.075 // 0...1
const OUT_X = -10000, OUT_Y = -10000
let cursorPoint = { x: OUT_X, y: OUT_Y }
let cachedActionRadius = 0
let cachedMinSide = 0
//

// pets
const FORM_HEIGHT = 560
const PET_LEFT_OFFSET_X = -120
const PET_CENTER_OFFSET_X = 0
const PET_RIGHT_OFFSET_X = 120
const PET_ANIMATION_DURATION = 1500
const PET_BOTTOM_MARGIN = 0
const EYES_SPEED = 0.1 // коэффициент плавности движения глаз (0-1)
const EYE_SCREEN_HEIGHT_RATE = 0.5 // доля высоты экрана для максимального движения глаз

const PET_HIDE_CURSOR_DISTANCE = 160
const PET_HIDE_CURSOR_Y_LEFT = 120
const PET_HIDE_CURSOR_Y_CENTER = 120
const PET_HIDE_CURSOR_Y_RIGHT = 120

const PET_CONFIGS = [
    // Pet 1 (left)
    {
        body: { src: "pet_1.png", width: 361, height: 368 },
        eyes: { src: "pet_1_eyes.png", width: 128, height: 52, center: {x: 189, y: 146}, maxOffset: 20 }
    },
    // Pet 2 (center)
    {
        body: { src: "pet_2.png", width: 263, height: 405 },
        eyes: { src: "pet_2_eyes.png", width: 164, height: 56, center: {x: 135, y: 140}, maxOffset: 16 }
    },
    // Pet 3 (right)
    {
        body: { src: "pet_3.png", width: 569, height: 387 },
        eyes: { src: "pet_3_eyes.png", width: 126, height: 52, center: {x: 265, y: 125}, maxOffset: 20 }
    }
]
let pets = []
function initPets() {
    pets = PET_CONFIGS.map( (config, index) => new Pet(config.body, config.eyes, index) )
}

function updatePets() {
    pets.forEach(pet => {
        if (pet.loaded) {
            pet.updatePosition()
        }
    })
}

// squares - ОБНОВЛЕННЫЕ КОНСТАНТЫ
const MIN_SIZE = 2
const MAX_SIZE = 20
const BRIGHTNESS_STEPS = config ? config.brightnessSteps : 1000

// Скорости для курсора
const BRIGHTNESS_CURSOR_SPEED_ON = config ? config.brightnessCursorSpeedOn :  0.0005  // скорость зажигания при наведении курсора
const BRIGHTNESS_CURSOR_SPEED_OFF = config ? config.brightnessCursorSpeedOff :  0.0003 // скорость угасания после отвода курсора

// Скорости для обычного режима
const BRIGHTNESS_SPEED_ON = config ? config.brightnessSpeedOn :  0.001  // средняя скорость загорания
const BRIGHTNESS_SPEED_OFF = config ? config.brightnessSpeedOff :  0.0008 // средняя скорость затухания

// Разбросы скоростей
const BRIGHTNESS_SPEED_OFFSET_RATE_ON = config ? config.brightnessSpeedOffsetRateOn : 0.1   // разброс средней скорости розжига
const BRIGHTNESS_SPEED_OFFSET_RATE_OFF = config ? config.brightnessSpeedOffsetRateOff : 0.15  // разброс средней скорости затухания

// Минимальные и максимальные скорости
const BRIGHTNESS_MIN_SPEED_ON = BRIGHTNESS_SPEED_ON * (1 - BRIGHTNESS_SPEED_OFFSET_RATE_ON)
const BRIGHTNESS_MAX_SPEED_ON = BRIGHTNESS_SPEED_ON * (1 + BRIGHTNESS_SPEED_OFFSET_RATE_ON)
const BRIGHTNESS_MIN_SPEED_OFF = BRIGHTNESS_SPEED_OFF * (1 - BRIGHTNESS_SPEED_OFFSET_RATE_OFF)
const BRIGHTNESS_MAX_SPEED_OFF = BRIGHTNESS_SPEED_OFF * (1 + BRIGHTNESS_SPEED_OFFSET_RATE_OFF)

const CHANCE_LOW_BRIGHTNESS = config ? config.chanceLowBrightness : 0.99987 // вероятность минимальной яркости

// Базовый цвет из конфига (самый яркий)
const baseColor = config && config.RGB ? config.RGB : [30, 164, 79]
// Яркости из конфига
const MIN_BRIGHTNESS = config && config.minBrightness ? config.minBrightness : 0.12
const MAX_BRIGHTNESS = config && config.brightness ? config.brightness : 0.38

// offset
const CEIL_SIZE = MAX_SIZE + 4

// Функция для получения HSL из RGB
function rgbToHsl(r, g, b) {
    r /= 255
    g /= 255
    b /= 255
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    let h, s, l = (max + min) / 2

    if (max === min) {
        h = s = 0 // achromatic
    } else {
        const d = max - min
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break
            case g: h = (b - r) / d + 2; break
            case b: h = (r - g) / d + 4; break
        }
        h /= 6
    }
    return [h, s, l]
}

// Функция для получения RGB из HSL
function hslToRgb(h, s, l) {
    let r, g, b

    if (s === 0) {
        r = g = b = l // achromatic
    } else {
        const hue2rgb = (p, q, t) => {
            if (t < 0) t += 1
            if (t > 1) t -= 1
            if (t < 1/6) return p + (q - p) * 6 * t
            if (t < 1/2) return q
            if (t < 2/3) return p + (q - p) * (2/3 - t) * 6
            return p
        }

        const q = l < 0.5 ? l * (1 + s) : l + s - l * s
        const p = 2 * l - q
        r = hue2rgb(p, q, h + 1/3)
        g = hue2rgb(p, q, h)
        b = hue2rgb(p, q, h - 1/3)
    }

    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)]
}

// Преобразуем базовый цвет в HSL
const [baseHue, baseSaturation, baseLightness] = rgbToHsl(baseColor[0], baseColor[1], baseColor[2])

// Создаем палитру цветов с разной яркостью (только Lightness меняется)
const colorPalette = new Array(BRIGHTNESS_STEPS)

for (let i = 0; i < BRIGHTNESS_STEPS; i++) {
    const t = i / (BRIGHTNESS_STEPS - 1) // от 0 до 1
    // Меняем только яркость от MIN_BRIGHTNESS до MAX_BRIGHTNESS
    const lightness = MIN_BRIGHTNESS + t * (MAX_BRIGHTNESS - MIN_BRIGHTNESS)
    const rgb = hslToRgb(baseHue, baseSaturation, lightness)
    colorPalette[i] = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
}

function getColorByBrightness(brightness) {
    const normalizedBrightness = Math.max(0, Math.min(1, brightness))
    const index = Math.round(normalizedBrightness * (BRIGHTNESS_STEPS - 1))
    return colorPalette[Math.max(0, Math.min(BRIGHTNESS_STEPS - 1, index))]
}

const colorBuckets = new Array(BRIGHTNESS_STEPS)

function initColorBuckets() {
    for (let i = 0; i < BRIGHTNESS_STEPS; i++) {
        colorBuckets[i] = []
    }
}

function getRandom(min, max) {
    return min + Math.random() * (max - min)
}

// cursor
function getActionRadius() {
    const minSide = Math.min(canvas.width, canvas.height)
    if (minSide !== cachedMinSide) {
        cachedMinSide = minSide
        cachedActionRadius = minSide * ACTION_RADIUS_RATE
    }
    return cachedActionRadius
}

function updateCursorPosition(x, y) {
    cursorPoint.x = x
    cursorPoint.y = y
}

document.addEventListener('mousemove', (e) => {
    updateCursorPosition(e.clientX, e.clientY)
})
document.addEventListener('mouseleave', () => updateCursorPosition(OUT_X, OUT_Y))

document.addEventListener('touchmove', (e) => {
    e.preventDefault()
    const touch = e.touches[0]
    updateCursorPosition(touch.clientX, touch.clientY)
})
document.addEventListener('touchend', (e) => {
    e.preventDefault()
    updateCursorPosition(OUT_X, OUT_Y)
})
document.addEventListener('touchcancel', (e) => {
    e.preventDefault()
    updateCursorPosition(OUT_X, OUT_Y)
})
document.addEventListener('touchstart', (e) => {
    e.preventDefault()
    const touch = e.touches[0]
    updateCursorPosition(touch.clientX, touch.clientY)
})
//

class Square {
    constructor(x, y, size) {
        this.size = size
        this.x = x - this.size * 0.5
        this.y = y - this.size * 0.5
        
        if (Math.random() < CHANCE_LOW_BRIGHTNESS) this.brightness = 0
        else this.brightness = Math.random() * Math.random()
        
        // Начальная скорость - случайная из обычного режима
        this.brightnessSpeed = getRandom(BRIGHTNESS_MIN_SPEED_ON, BRIGHTNESS_MAX_SPEED_ON)
        this.brightnessSpeed *= Math.random() > 0.5 ? 1 : -1 
        
        this.colorIndex = Math.round(this.brightness * (BRIGHTNESS_STEPS - 1))
        this.colorIndex = Math.max(0, Math.min(BRIGHTNESS_STEPS - 1, this.colorIndex))
        
        this.isCursorNear = false
    }
    
    update(deltaTime, currentActionRadius) {
        const oldBrightness = this.brightness

        // Вычисляем расстояние до курсора (только если курсор не вне экрана)
        let dynamicChance = CHANCE_LOW_BRIGHTNESS
        let speedMultiplier = 1
        const wasCursorNear = this.isCursorNear
        this.isCursorNear = false
    
        if (cursorPoint.x !== OUT_X) {
            const centerX = this.x + this.size * 0.5
            const centerY = this.y + this.size * 0.5
            const dx = cursorPoint.x - centerX
            const dy = cursorPoint.y - centerY
            const distanceSquared = dx * dx + dy * dy
            const actionRadiusSquared = currentActionRadius * currentActionRadius
            
            if (distanceSquared < actionRadiusSquared) {
                this.isCursorNear = true
                const distance = Math.sqrt(distanceSquared)
                const proximity = 1 - (distance / currentActionRadius)
                dynamicChance = CHANCE_LOW_BRIGHTNESS * (1 - proximity)
                speedMultiplier = 1 + (HOVER_BRIGHTNESS_SPEED_RATE - 1) * proximity
            }
        }

        const isAtMin = this.brightness <= 0
        const isAtMax = this.brightness >= 1

        // Обработка изменения скорости при входе/выходе из зоны курсора
        if (wasCursorNear !== this.isCursorNear) {
            if (this.isCursorNear) {
                // Курсор вошел в зону - используем курсорные скорости
                if (this.brightnessSpeed > 0) {
                    this.brightnessSpeed = BRIGHTNESS_CURSOR_SPEED_ON * speedMultiplier
                } else {
                    this.brightnessSpeed = -BRIGHTNESS_CURSOR_SPEED_OFF
                }
            } else {
                // Курсор вышел из зоны - возвращаемся к обычным скоростям
                if (this.brightnessSpeed > 0) {
                    this.brightnessSpeed = getRandom(BRIGHTNESS_MIN_SPEED_ON, BRIGHTNESS_MAX_SPEED_ON)
                } else {
                    this.brightnessSpeed = -getRandom(BRIGHTNESS_MIN_SPEED_OFF, BRIGHTNESS_MAX_SPEED_OFF)
                }
            }
        }

        if (isAtMin) {
            this.brightness = 0
            
            if (Math.random() < dynamicChance) {
                this.brightnessSpeed = 0
            } else {
                if (this.isCursorNear) {
                    // В зоне курсора - используем курсорную скорость зажигания
                    this.brightnessSpeed = BRIGHTNESS_CURSOR_SPEED_ON * speedMultiplier
                } else {
                    // Вне зоны курсора - обычная скорость зажигания
                    this.brightnessSpeed = getRandom(BRIGHTNESS_MIN_SPEED_ON, BRIGHTNESS_MAX_SPEED_ON)
                }
                this.brightness += this.brightnessSpeed * deltaTime
            }
        } else if (isAtMax) {
            this.brightness = 1
            if (this.isCursorNear) {
                // В зоне курсора - используем курсорную скорость затухания
                this.brightnessSpeed = -BRIGHTNESS_CURSOR_SPEED_OFF
            } else {
                // Вне зоны курсора - обычная скорость затухания
                this.brightnessSpeed = -getRandom(BRIGHTNESS_MIN_SPEED_OFF, BRIGHTNESS_MAX_SPEED_OFF)
            }
            this.brightness += this.brightnessSpeed * deltaTime
        } else {
            // Обновление скорости при изменении proximity курсора
            if (this.isCursorNear) {
                const centerX = this.x + this.size * 0.5
                const centerY = this.y + this.size * 0.5
                const dx = cursorPoint.x - centerX
                const dy = cursorPoint.y - centerY
                const distance = Math.sqrt(dx * dx + dy * dy)
                const proximity = 1 - (distance / currentActionRadius)
                speedMultiplier = 1 + (HOVER_BRIGHTNESS_SPEED_RATE - 1) * proximity
                
                if (this.brightnessSpeed > 0) {
                    this.brightnessSpeed = BRIGHTNESS_CURSOR_SPEED_ON * speedMultiplier
                } else {
                    this.brightnessSpeed = -BRIGHTNESS_CURSOR_SPEED_OFF
                }
            }
            
            this.brightness += this.brightnessSpeed * deltaTime
        }
        
        if (this.brightness !== oldBrightness) {
            const newColorIndex = Math.round(this.brightness * (BRIGHTNESS_STEPS - 1))
            const clampedIndex = Math.max(0, Math.min(BRIGHTNESS_STEPS - 1, newColorIndex))
            
            if (clampedIndex !== this.colorIndex) {
                const oldBucket = colorBuckets[this.colorIndex]
                const index = oldBucket.indexOf(this)
                if (index > -1) oldBucket.splice(index, 1)
                
                this.colorIndex = clampedIndex
                colorBuckets[this.colorIndex].push(this)
            }
        }
    }
}

let squares = []
let lastTime = 0
let animationId = null
let isAnimating = false

function createSquares() {
    squares = []
    initColorBuckets()
    
    const cols = Math.ceil(canvas.width / CEIL_SIZE)
    const rows = Math.ceil(canvas.height / CEIL_SIZE)
    const start = CEIL_SIZE * 0.5
    
    for (let row = 0; row < rows; row++) {
        const y = start + row * CEIL_SIZE
        for (let col = 0; col < cols; col++) {
            sizeIndex++
            if (sizeIndex === SIZES.length) sizeIndex = 0
            const size = SIZES[sizeIndex]
            if (size === 0) continue

            const x = start + col * CEIL_SIZE
            const square = new Square(x, y, size)
            squares.push(square)
            colorBuckets[square.colorIndex].push(square)
        }
    }
}

function drawBg() {
    context.clearRect(0, 0, canvas.width, canvas.height)
    
    for (let i = 0; i < BRIGHTNESS_STEPS; i++) {
        const bucket = colorBuckets[i]
        const bucketLength = bucket.length
        
        if (bucketLength === 0) continue
        
        context.fillStyle = colorPalette[i]
        
        for (let j = 0; j < bucketLength; j++) {
            const square = bucket[j]
            context.fillRect(square.x, square.y, square.size, square.size)
        }
    }
}

class Pet {
    constructor(bodyConfig, eyesConfig, positionIndex) {
        this.bodyConfig = bodyConfig
        this.eyesConfig = eyesConfig
        this.positionIndex = positionIndex
        
        this.bodyImage = new Image()
        this.eyesImage = new Image()
        this.loaded = false
        
        this.targetY = 0
        this.currentY = 0
        this.currentX = 0
        this.scale = 1
        this.scaledWidth = bodyConfig.width
        this.scaledHeight = bodyConfig.height
        
        // Кэшируем масштабированные значения для глаз
        this.scaledEyesCenterX = 0
        this.scaledEyesCenterY = 0
        this.scaledMaxOffset = 0
        this.scaledEyesWidth = 0
        this.scaledEyesHeight = 0
        
        // Новые поля для логики глаз
        this.pet_eye_rate = 0
        this.currentEyesOffset = { x: 0, y: 0 }
        this.targetEyesOffset = { x: 0, y: 0 }
        
        this.animationStartTime = 0
        this.isAnimating = false
        this.isHidden = true
        
        this.loadImages()
    }
    
    startEntranceAnimation() {
        this.isHidden = false
        this.isAnimating = true
        this.animationStartTime = performance.now()
        this.currentY = canvas.height
    }
    
    loadImages() {
        let imagesToLoad = 2
        const onImageLoad = () => {
            imagesToLoad--
            if (imagesToLoad === 0) {
                this.loaded = true
                this.calculateScale()
                this.calculateEyesCache()
                this.startEntranceAnimation()
            }
        }
        
        this.bodyImage.src = this.bodyConfig.src
        this.eyesImage.src = this.eyesConfig.src
        this.bodyImage.onload = onImageLoad
        this.eyesImage.onload = onImageLoad
    }
    
    calculateScale() {
        const availableHeight = (canvas.height - FORM_HEIGHT) * 0.5
        this.scale = Math.min(availableHeight / this.bodyConfig.height, 1)
        this.scaledWidth = this.bodyConfig.width * this.scale
        this.scaledHeight = this.bodyConfig.height * this.scale
        
        this.pet_eye_rate = canvas.height * EYE_SCREEN_HEIGHT_RATE
    }
    
    calculateEyesCache() {
        this.scaledEyesCenterX = this.eyesConfig.center.x * this.scale
        this.scaledEyesCenterY = this.eyesConfig.center.y * this.scale
        this.scaledMaxOffset = this.eyesConfig.maxOffset * this.scale
        this.scaledEyesWidth = this.eyesConfig.width * this.scale
        this.scaledEyesHeight = this.eyesConfig.height * this.scale
    }
    
    getHideDistance() {
        switch(this.positionIndex) {
            case 0: return PET_HIDE_CURSOR_Y_LEFT
            case 1: return PET_HIDE_CURSOR_Y_CENTER
            case 2: return PET_HIDE_CURSOR_Y_RIGHT
            default: return 200
        }
    }
    
    updatePosition() {
        // Получаем смещение для текущего персонажа
        let offsetX = 0
        switch(this.positionIndex) {
            case 0: // left
                offsetX = PET_LEFT_OFFSET_X
                break
            case 1: // center
                offsetX = PET_CENTER_OFFSET_X
                break
            case 2: // right
                offsetX = PET_RIGHT_OFFSET_X
                break
        }
        
        // Центрируем по горизонтали и применяем смещение
        this.currentX = (canvas.width / 2) + offsetX - (this.scaledWidth / 2)
        
        // Базовая позиция (когда курсор далеко)
        const baseY = canvas.height - this.scaledHeight - PET_BOTTOM_MARGIN
        
        // Вычисляем смещение для прятания
        let hideOffset = 0
        
        if (cursorPoint.x !== OUT_X) {
            // Центр персонажа для расчета расстояния
            const petCenterX = this.currentX + this.scaledWidth / 2
            const petCenterY = this.currentY + this.scaledHeight / 2
            
            // Расстояние от курсора до центра персонажа
            const dx = cursorPoint.x - petCenterX
            const dy = cursorPoint.y - petCenterY
            const distance = Math.sqrt(dx * dx + dy * dy)
            
            // Если курсор близко - прячемся пропорционально расстоянию
            if (distance < PET_HIDE_CURSOR_DISTANCE) {
                const hideRatio = 1 - (distance / PET_HIDE_CURSOR_DISTANCE)
                hideOffset = this.getHideDistance() * hideRatio
            }
        }
        
        this.targetY = baseY + hideOffset
        
        if (this.isAnimating) {
            const elapsed = performance.now() - this.animationStartTime
            const progress = Math.min(elapsed / PET_ANIMATION_DURATION, 1)
            
            const easeOut = 1 - Math.pow(1 - progress, 3)
            this.currentY = canvas.height - (canvas.height - this.targetY) * easeOut
            
            if (progress === 1) {
                this.isAnimating = false
            }
        } else {
            // Плавное движение к целевой позиции
            const moveSpeed = 0.1
            this.currentY += (this.targetY - this.currentY) * moveSpeed
        }
    }
    
    updateEyes(mouseX, mouseY) {
        if (this.isHidden) return
        
        const eyesCenterX = this.currentX + this.scaledEyesCenterX
        const eyesCenterY = this.currentY + this.scaledEyesCenterY
        
        let dx = mouseX - eyesCenterX
        let dy = mouseY - eyesCenterY
        
        const distanceToCursor = Math.sqrt(dx * dx + dy * dy)
        
        let offsetRatio = 0
        if (distanceToCursor > 0) {
            offsetRatio = Math.min(distanceToCursor / this.pet_eye_rate, 1)
        }
        
        if (distanceToCursor > 0) {
            dx = (dx / distanceToCursor) * this.scaledMaxOffset * offsetRatio
            dy = (dy / distanceToCursor) * this.scaledMaxOffset * offsetRatio
        }
        
        this.targetEyesOffset = { x: dx, y: dy }
        
        this.currentEyesOffset.x += (this.targetEyesOffset.x - this.currentEyesOffset.x) * EYES_SPEED
        this.currentEyesOffset.y += (this.targetEyesOffset.y - this.currentEyesOffset.y) * EYES_SPEED
    }
    
    calculateEyesPosition() {
        const eyesCenterX = this.currentX + this.scaledEyesCenterX
        const eyesCenterY = this.currentY + this.scaledEyesCenterY
        
        return {
            x: eyesCenterX + this.currentEyesOffset.x - this.scaledEyesWidth / 2,
            y: eyesCenterY + this.currentEyesOffset.y - this.scaledEyesHeight / 2
        }
    }
    
    draw(context, mouseX, mouseY) {
        if (!this.loaded || this.isHidden) return
        
        this.updatePosition()
        
        if (!this.isAnimating) {
            this.updateEyes(mouseX, mouseY)
        }
        
        context.drawImage(
            this.bodyImage, 
            this.currentX, 
            this.currentY, 
            this.scaledWidth, 
            this.scaledHeight
        )
        
        const eyesPos = this.calculateEyesPosition()
        context.drawImage(
            this.eyesImage,
            eyesPos.x,
            eyesPos.y,
            this.scaledEyesWidth,
            this.scaledEyesHeight
        )
    }
    
    resize() {
        this.calculateScale()
        this.calculateEyesCache()
    }
}

function animate(currentTime) {
    const deltaTime = currentTime - lastTime
    lastTime = currentTime
    
    const currentActionRadius = getActionRadius()
    
    for (let i = 0; i < squares.length; i++) {
        squares[i].update(deltaTime, currentActionRadius)
    }

    drawBg()
    
    pets.forEach(pet => pet.draw(context, cursorPoint.x, cursorPoint.y))

    if (isAnimating) {
        animationId = requestAnimationFrame(animate)
    }
}

function startAnimation() {
    if (!isAnimating) {
        isAnimating = true
        lastTime = performance.now()
        animationId = requestAnimationFrame(animate)
    }
}

function stopAnimation() {
    isAnimating = false
    if (animationId) {
        cancelAnimationFrame(animationId)
        animationId = null
    }
}

function resizeCanvas() {
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    
    stopAnimation()
    createSquares()

    pets.forEach( pet => pet.resize() )
    
    if (isAnimating) startAnimation()
}

window.addEventListener('focus', startAnimation)
window.addEventListener('blur', stopAnimation)

resizeCanvas()
window.addEventListener('resize', resizeCanvas)

initPets()
startAnimation()