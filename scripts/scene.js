import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
import { FloatingAnimation } from './floatingAnimation.js';

// ========================= Динамическое разрешение =========================
class DynamicResolution {
    constructor(renderer, targetFPS = 60) {
        this.renderer = renderer;
        this.targetFPS = targetFPS;
        this.currentScale = 1;
        this.frames = [];
        this.lastTime = performance.now();
        this.updateInterval = 300;
        this.lastUpdateTime = 0;
    }

    update() {
        const currentTime = performance.now();
        const delta = currentTime - this.lastTime;

        if (delta > 0) {
            const fps = 1000 / delta;
            this.frames.push(fps);
            if (this.frames.length > 30) this.frames.shift();
        }

        this.lastTime = currentTime;

        if (currentTime - this.lastUpdateTime > this.updateInterval && this.frames.length > 10) {
            this.adjustQuality();
            this.lastUpdateTime = currentTime;
        }
    }

    adjustQuality() {
        if (this.frames.length === 0) return;

        const avgFPS = this.frames.reduce((a, b) => a + b) / this.frames.length;
        let newScale = this.currentScale;

        if (avgFPS < this.targetFPS - 10) {
            newScale = Math.max(0.5, this.currentScale - 0.1);
        } else if (avgFPS > this.targetFPS + 15 && this.currentScale < 1) {
            newScale = Math.min(1, this.currentScale + 0.05);
        }

        if (newScale !== this.currentScale) {
            this.currentScale = newScale;
            this.applyResolutionScale();
        }
    }

    applyResolutionScale() {
        const pixelRatio = Math.min(window.devicePixelRatio, isMobile ? 1 : 2) * this.currentScale;
        this.renderer.setPixelRatio(pixelRatio);
    }

    forceResolutionUpdate() {
        this.applyResolutionScale();
    }
}

// ========================= Менеджер кнопочек =========================
class ButtonManager {
    constructor() {
        this.buttons = new Map();
    }

    onMouseMove(event) {
        mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    }

    addButton(buttonMesh, callback) {
        this.buttons.set(buttonMesh, callback);
    }

    removeButton(buttonMesh) {
        this.buttons.delete(buttonMesh);
    }

    onClick(event) {

        this.onMouseMove(event);

        raycaster.setFromCamera(mouse, camera);

        // Сборка всех мешей, даже дочерних
        const allMeshes = [];
        this.buttons.forEach((callback, buttonObject) => {
            // Если объект имеет дочерние меши, добавляем их все
            buttonObject.traverse((child) => {
                if (child.isMesh) {
                    allMeshes.push(child);
                }
            });
        });

        const intersects = raycaster.intersectObjects(allMeshes, false);

        if (intersects.length > 0) {
            const clickedMesh = intersects[0].object;

            // Поиск родительского объекта
            let parentObject = clickedMesh;
            while (parentObject.parent && !this.buttons.has(parentObject)) {
                parentObject = parentObject.parent;
            }

            const callback = this.buttons.get(parentObject);
            if (callback) {
                callback();
            }
        }
    }
}

// ========================= Камера контроллер =========================
class CameraController {
    constructor(camera, renderer) {
        this.camera = camera;
        this.renderer = renderer;
        this.targetPosition = new THREE.Vector3();
        this.targetLookAt = new THREE.Vector3();
        this.speed = 0.05;
        this.isMoving = false;

        // Use a dummy object to calculate the target quaternion
        this.dummyCamera = new THREE.PerspectiveCamera();

        this.cameraAngles = new Map();
        this.setupCameraAngles();
    }

    setupCameraAngles() {
        //Предустановленные позиции камеры
        this.cameraAngles.set('default', {
            position: new THREE.Vector3(0, 7, 0),
            lookAt: new THREE.Vector3(0, 7, -2)
        });

        this.cameraAngles.set('building', {
            position: new THREE.Vector3(0, 7, 5),
            lookAt: new THREE.Vector3(0, 6, 0)
        });

        this.cameraAngles.set('photoCloseup', {
            position: new THREE.Vector3(0, 6.5, 1),
            lookAt: new THREE.Vector3(0, 6.5, 0)
        });

        this.cameraAngles.set('screenView', {
            position: new THREE.Vector3(0, 7.3, 20),
            lookAt: new THREE.Vector3(0, 7, -1)
        });
    }

    moveToAngle(angleName, duration = 1000) {
        const angle = this.cameraAngles.get(angleName);
        if (angle) {
            this.moveTo(
                angle.position.x, angle.position.y, angle.position.z,
                angle.lookAt.x, angle.lookAt.y, angle.lookAt.z,
                duration
            );
            return angle;
        }
        return null;
    }

    moveTo(x, y, z, lookAtX = 0, lookAtY = 0, lookAtZ = 0, duration = 1000) {
        this.targetPosition.set(x, y, z);
        this.targetLookAt.set(lookAtX, lookAtY, lookAtZ);
        this.isMoving = true;
    }

    update() {
        if (!this.isMoving) return;

        const positionDistance = this.camera.position.distanceTo(this.targetPosition);

        this.dummyCamera.position.copy(this.camera.position);
        this.dummyCamera.lookAt(this.targetLookAt);
        const targetQuaternion = this.dummyCamera.quaternion;

        const rotationAngle = this.camera.quaternion.angleTo(targetQuaternion);

        this.camera.position.lerp(this.targetPosition, this.speed);

        this.camera.quaternion.slerp(targetQuaternion, this.speed);

        if (positionDistance < 0.005 && rotationAngle < 0.01) {
            this.isMoving = false;
        }
    }

    // Быстрые переходы
    toDefaultView() { return this.moveToAngle('default'); }
    toBuildingView() { return this.moveToAngle('building'); }
    toPhotoCloseup() { return this.moveToAngle('photoCloseup'); }
    toScreenView() { return this.moveToAngle('screenView'); }
}

// ========================= Глобальные переменные =========================
let Building, PhotoFrame1, PhotoFrameScreen1;
let HitBoxTutoring, HitBoxTheatre, HitBoxBio, HitBoxFilmography, HitBoxCertificates;

// ========================= ХитБоксы =========================
const HitBoxMaterial = new THREE.MeshBasicMaterial( {transparent: true, opacity: 0, color: "#FF00FF" } );
const HitBoxDefaultG = new THREE.BoxGeometry( 0.12, 0.03, 0.1 );

HitBoxTutoring = new THREE.Mesh(HitBoxDefaultG, HitBoxMaterial);
HitBoxTheatre = new THREE.Mesh(HitBoxDefaultG, HitBoxMaterial);
HitBoxBio = new THREE.Mesh(HitBoxDefaultG, HitBoxMaterial);
HitBoxFilmography = new THREE.Mesh(HitBoxDefaultG, HitBoxMaterial);
HitBoxCertificates = new THREE.Mesh(HitBoxDefaultG, HitBoxMaterial);

const scene = new THREE.Scene();
window.scene = scene;

const camera = new THREE.PerspectiveCamera(
    isMobile ? 120 : 75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

camera.position.set( 0, 7, 0 );

HitBoxTheatre.position.set( 0, 0.075, 0 );
HitBoxTutoring.position.set( 0, 0.036, 0 );
HitBoxBio.position.set( 0, 0.155, 0 );
HitBoxFilmography.position.set( 0, 0.113, 0 );
HitBoxCertificates.position.set( 0, 0, 0 );

const renderer = new THREE.WebGLRenderer({
    canvas: document.querySelector('#bg'),
    antialias: true,
    powerPreference: "high-performance"
});


const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

const cameraController = new CameraController(camera, renderer);
const buttonManager = new ButtonManager();
const dynamicResolution = new DynamicResolution(renderer, isMobile ? 50 : 60);
const floatingAnimation = new FloatingAnimation();

//Свет
//( 0.005, 6.4, -1.4 );
const menuLight = new THREE.PointLight( 0xffffff );
const sun = new THREE.PointLight( 0xffffff );
sun.position.set( 0.2, 10, -5 );
menuLight.position.set( 0.005, 9, 2 );
const ambientLight = new THREE.AmbientLight( 0xffffff );
scene.add(sun, ambientLight, menuLight);
menuLight.intensity = 7;

//Скабоксек
function createSkyboxEquirectangular() {
    const loader = new THREE.TextureLoader();
    loader.load('./images/textures/whiteSkyBox.jpg', (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        scene.background = texture;
        scene.environment = texture;
    });
}

//========================= СкайбоксекПроцедура =========================

let skyboxMesh;

function createProceduralSkybox() {
    const width = 4096;
    const height = width;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });

    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#0a0a1a');
    gradient.addColorStop(0.4, '#1a1030');
    gradient.addColorStop(0.6, '#1a1030');
    gradient.addColorStop(1, '#0a0a1a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const nebulaPurple = ctx.createRadialGradient(width*0.2, height*0.3, 0, width*0.2, height*0.3, width*0.5);
    nebulaPurple.addColorStop(0, 'rgba(140, 80, 200, 0.7)');
    nebulaPurple.addColorStop(0.5, 'rgba(80, 40, 120, 0.08)');
    nebulaPurple.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nebulaPurple;
    ctx.fillRect(0, 0, width, height);

    const nebulaBlue = ctx.createRadialGradient(width*0.8, height*0.7, 0, width*0.8, height*0.7, width*0.6);
    nebulaBlue.addColorStop(0, 'rgba(60, 100, 220, 0.12)');
    nebulaBlue.addColorStop(0.6, 'rgba(30, 50, 150, 0.05)');
    nebulaBlue.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nebulaBlue;
    ctx.fillRect(0, 0, width, height);

    const nebulaRed = ctx.createRadialGradient(width*0.5, height*0.2, 0, width*0.5, height*0.2, width*0.4);
    nebulaRed.addColorStop(0, 'rgba(200, 80, 100, 0.1)');
    nebulaRed.addColorStop(0.7, 'rgba(100, 30, 50, 0.03)');
    nebulaRed.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nebulaRed;
    ctx.fillRect(0, 0, width, height);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1, 1);
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;

    const geometry = new THREE.SphereGeometry(500, 128, 64);

    const material = new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.BackSide,
        toneMapped: true
    });

    if (skyboxMesh) scene.remove(skyboxMesh);

    skyboxMesh = new THREE.Mesh(geometry, material);
    skyboxMesh.name = 'Skybox';
    scene.add(skyboxMesh);

    scene.background = null;
}

function createMobileOptimizedSkybox() {
    const width = 2048;
    const height = width;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#0a0a1a');
    gradient.addColorStop(0.5, '#1a1030');
    gradient.addColorStop(1, '#0a0a1a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const nebula = ctx.createRadialGradient(width*0.5, height*0.5, 0, width*0.5, height*0.5, width*0.7);
    nebula.addColorStop(0, 'rgba(100, 70, 150, 0.1)');
    nebula.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, width, height);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    const geometry = new THREE.SphereGeometry(500, 64, 32);

    if (skyboxMesh) scene.remove(skyboxMesh);

    skyboxMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.BackSide
    }));
    skyboxMesh.name = 'Skybox';
    scene.add(skyboxMesh);

    scene.background = null;
}

//Загрузка текстурок
const textureLoader = new THREE.TextureLoader();

function loadTexture(path) {
    return new Promise((resolve, reject) => {
        textureLoader.load(
            path,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;

                if (isMobile) {
                    texture.generateMipmaps = true;
                    texture.minFilter = THREE.LinearMipmapLinearFilter;
                }
                resolve(texture);
            },
            undefined,
            (error) => {
                console.error('Error loading texture:', error);
                reject(error);
            }
        );
    });
}

//Текстуры аплаятся уря :3
function applyTextureToPhotoFrame(model, texture, targetName = 'Picture') {
    model.traverse((child) => {
        if (child.isMesh && child.material) {
            if (child.name.includes(targetName)) {

                if (child.material.dispose) {
                    child.material.dispose();
                }

                const newMaterial = new THREE.MeshStandardMaterial({
                    map: texture,
                    roughness: 0.7,
                    metalness: 0.1,
                    transparent: false,
                });

                child.material = newMaterial;
                child.material.needsUpdate = true;
            }
        }
    });
}

//Настройки рендерера (чуть-чуть)
renderer.toneMapping = THREE.ACESFilmicToneMapping;
sun.intensity = 100.0;
ambientLight.intensity = 1.2;
renderer.toneMappingExposure = 0.7;

// ========================= Лоадинг моделей =========================
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
const GLTFloader = new GLTFLoader();
GLTFloader.setDRACOLoader(dracoLoader);

function loadModel(path, name, position = null, rotation = null, scale = null) {
    return new Promise((resolve, reject) => {
        GLTFloader.load(
            path,
            function (gltf) {
                const model = gltf.scene;
                model.name = name;

                if (position) model.position.set(position.x, position.y, position.z);
                if (rotation) model.rotation.set(rotation.x, rotation.y, rotation.z);
                if (scale) model.scale.set(scale.x, scale.y, scale.z);

                scene.add(model);
                resolve(model);
            },
            undefined,
            (error) => {
                console.error('Error loading GLB model:', error);
                reject(error);
            }
        );
    });
}

async function loadMultipleModels() {
    const [building, frame, inna1, screenMenu] = await Promise.all([
        loadModel('./3DM/DoricBuilding.glb', 'DoricBuilding'),
        loadModel('./3DM/PhotoFrameEmpty.glb', 'PhotoFrame1', { x: 0.005, y: 6.9, z: -0.25 }, { x: 0, y: 0, z: 0 }),
        loadTexture('./images/textures/inna1.png'),
        loadTexture('./images/textures/ScreenMenu.png'),
    ]);
    Building = building;
    PhotoFrame1 = frame;

    PhotoFrame1.position.set( 9, 9, 9 );
    PhotoFrameScreen1 = PhotoFrame1.clone();
    PhotoFrameScreen1.name = 'ScreenFrame';
    PhotoFrameScreen1.scale.set( 9, 8, 1 );

    if (isMobile == true) {
        PhotoFrameScreen1.position.set( 0.005, 6.6, -1 );
    }
    else {
        PhotoFrameScreen1.position.set( 0.005, 6.4, -1.4 );
    }
    PhotoFrameScreen1.rotation.set(0, 0, 0);

    scene.add(PhotoFrameScreen1);

    applyTextureToPhotoFrame(PhotoFrame1, inna1);
    applyTextureToPhotoFrame(PhotoFrameScreen1, screenMenu);

    PhotoFrameScreen1.add(HitBoxTutoring, HitBoxTheatre, HitBoxBio, HitBoxFilmography, HitBoxCertificates);
    setupButtons();

    setTimeout(() => {
        if (floatingAnimation) {
            floatingAnimation.scanScene(scene);
            floatingAnimation.start();
        }
    }, 1000);
}

// ========================= Объявление кнопочек =========================
const sectionViews = new Map([
    ['bio', [HitBoxBio, 30, 30, 30, 0]],
    ['filmography', [HitBoxFilmography, -30, 30, 30, 0]],
    ['certificates', [HitBoxCertificates, -30, 20, 30, 0]],
    ['theatre', [HitBoxTheatre, 0, 7, 20, 6.9]],
    ['tutoring', [HitBoxTutoring, 30, 20, 30, 0]],
]);

function updateCameraView() {
    const view = sectionViews.get(location.hash.slice(1));
    if (view) {
        const [, x, y, z, lookAtY] = view;
        cameraController.moveTo(x, y, z, 0, lookAtY, 0);
    } else {
        cameraController.toDefaultView();
    }
}

function setupButtons() {
    buttonManager.addButton(Building, () => cameraController.toDefaultView());
    buttonManager.addButton(PhotoFrame1, () => cameraController.toScreenView());
    buttonManager.addButton(PhotoFrameScreen1, () => cameraController.toDefaultView());
    for (const [section, [hitBox]] of sectionViews) {
        buttonManager.addButton(hitBox, () => { location.hash = section; });
    }
}

function handleResize() {
    // Обновляем камеру
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    // Обновляем рендерер
    renderer.setSize(window.innerWidth, window.innerHeight);

    // Если нужно динамическое разрешение
    if (dynamicResolution) {
        dynamicResolution.applyResolutionScale();
    }

}

window.addEventListener('resize', handleResize);

handleResize();

function animate() {
    const currentTime = performance.now();

    dynamicResolution.update();

    if (floatingAnimation && floatingAnimation.enabled) {
        floatingAnimation.update(currentTime);
    }

    cameraController.update();
    renderer.render(scene, camera);

}

const useSkybox = Math.random() > 0.1;
const useWhiteBackground = useSkybox && Math.random() >= 0.8;
if (useWhiteBackground) {
    scene.background = new THREE.Color(0xffffff);
} else if (useSkybox) {
    if (isMobile) createMobileOptimizedSkybox();
    else createProceduralSkybox();
}
const starColor = useWhiteBackground ? 0x000000 : 0xffffff;
const starMaterial = new THREE.MeshStandardMaterial({
    color: starColor,
    emissive: starColor,
    emissiveIntensity: 12,
    roughness: 0,
});

//Звездашки :3
const starGeometry = new THREE.SphereGeometry(0.1, 12, 8);
const stars = new THREE.InstancedMesh(starGeometry, starMaterial, isMobile ? 100 : 500);
stars.name = 'stars';
const starTransform = new THREE.Matrix4();
for (let i = 0; i < stars.count; i++) {
    starTransform.makeTranslation(
        THREE.MathUtils.randFloatSpread(100),
        THREE.MathUtils.randFloatSpread(100),
        THREE.MathUtils.randFloatSpread(100)
    );
    stars.setMatrixAt(i, starTransform);
}
stars.instanceMatrix.needsUpdate = true;
scene.add(stars);

//Онимейшн луууп
renderer.setAnimationLoop(animate);
window.optimizationSystems = {
    dynamicResolution,
    floatingAnimation
};

window.FloatingAnimation = floatingAnimation;

window.addEventListener('hashchange', updateCameraView);
renderer.domElement.addEventListener('click', event => buttonManager.onClick(event));
updateCameraView();

export const sceneReady = loadMultipleModels().then(() => {
    renderer.render(scene, camera);
});
