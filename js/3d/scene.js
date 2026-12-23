/**
 * Scene.js - Manages the 3D scene, camera, and renderer
 */
class Scene3D {
    constructor() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x87CEEB);

        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 10000);
        this.camera.position.set(0, 2, 5);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        const container = document.getElementById('gameCanvas');
        container.appendChild(this.renderer.domElement);

        this.setupLights();

        // First-person state (native pointer lock avoids competing controllers)
        this.firstPersonMode = false;
        this.isPointerLocked = false;
        this.fpYaw = 0;
        this.fpPitch = 0;
        this.savedOrbit = null;

        this.setupControls();

        window.addEventListener('resize', () => this.onWindowResize(), false);

        this.trainGroup = new THREE.Group();
        this.scene.add(this.trainGroup);

        this.trackGroup = new THREE.Group();
        this.scene.add(this.trackGroup);

        this.terrainGroup = new THREE.Group();
        this.scene.add(this.terrainGroup);
    }

    setupLights() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(100, 100, 50);
        directionalLight.castShadow = true;

        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        directionalLight.shadow.camera.near = 0.5;
        directionalLight.shadow.camera.far = 500;
        directionalLight.shadow.camera.left = -100;
        directionalLight.shadow.camera.right = 100;
        directionalLight.shadow.camera.top = 100;
        directionalLight.shadow.camera.bottom = -100;

        this.scene.add(directionalLight);
    }

    setupControls() {
        this.orbitControls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
        this.orbitControls.enableDamping = true;
        this.orbitControls.dampingFactor = 0.25;
        this.orbitControls.screenSpacePanning = false;
        this.orbitControls.maxPolarAngle = Math.PI / 2;
        this.orbitControls.enabled = true;

        const canvas = this.renderer.domElement;
        canvas.addEventListener('click', () => {
            if (this.firstPersonMode && document.pointerLockElement !== canvas && canvas.requestPointerLock) {
                canvas.requestPointerLock();
            }
        });
        document.addEventListener('pointerlockchange', () => {
            this.isPointerLocked = document.pointerLockElement === canvas;
        });
        document.addEventListener('mousemove', (event) => {
            if (!this.firstPersonMode || !this.isPointerLocked) return;
            this.fpYaw -= event.movementX * 0.002;
            this.fpPitch = Math.max(-1.2, Math.min(1.2, this.fpPitch - event.movementY * 0.002));
        });
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    setFirstPersonMode(enabled) {
        if (enabled === this.firstPersonMode) return;
        this.firstPersonMode = enabled;

        if (enabled) {
            this.savedOrbit = {
                position: this.camera.position.clone(),
                target: this.orbitControls.target.clone()
            };
            this.orbitControls.enabled = false;
            this.fpYaw = 0;
            this.fpPitch = 0;
        } else {
            this.orbitControls.enabled = true;
            if (document.pointerLockElement === this.renderer.domElement && document.exitPointerLock) {
                document.exitPointerLock();
            }
            if (this.savedOrbit) {
                this.camera.position.copy(this.savedOrbit.position);
                this.orbitControls.target.copy(this.savedOrbit.target);
                this.savedOrbit = null;
                this.orbitControls.update();
            }
        }
    }

    attachCameraToTrain(train) {
        if (!this.firstPersonMode) return;
        const forward = train.direction.clone();
        forward.y = 0;
        if (forward.lengthSq() < 1e-12) {
            forward.set(1, 0, 0);
        } else {
            forward.normalize();
        }

        this.camera.position.set(
            train.position.x + forward.x * 5.2,
            train.position.y + 4.0,
            train.position.z + forward.z * 5.2
        );

        const lookDirection = forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.fpYaw);
        lookDirection.y = Math.tan(this.fpPitch);
        lookDirection.normalize();
        this.camera.lookAt(
            this.camera.position.x + lookDirection.x * 100,
            this.camera.position.y + lookDirection.y * 100,
            this.camera.position.z + lookDirection.z * 100
        );
    }

    followTrain(previousPosition, currentPosition) {
        if (this.firstPersonMode) return;
        const delta = new THREE.Vector3().subVectors(currentPosition, previousPosition);
        if (delta.lengthSq() < 1e-12) return;
        this.camera.position.add(delta);
        this.orbitControls.target.add(delta);
    }

    frameOn(position) {
        const target = new THREE.Vector3(position.x, position.y + 1, position.z);
        this.orbitControls.target.copy(target);
        this.camera.position.set(target.x - 18, target.y + 20, target.z + 38);
        this.orbitControls.update();
    }

    render() {
        if (this.orbitControls.enabled) {
            this.orbitControls.update();
        }
        this.renderer.render(this.scene, this.camera);
    }

    addTrackSegment(segment) {
        this.trackGroup.add(segment.mesh);
    }

    removeTrackSegment(segment) {
        this.trackGroup.remove(segment.mesh);
    }

    clearTracks() {
        while (this.trackGroup.children.length > 0) {
            this.trackGroup.remove(this.trackGroup.children[0]);
        }
    }
}
