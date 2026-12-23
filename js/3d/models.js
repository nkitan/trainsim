/**
 * Models.js - Contains 3D models for the railway simulator
 */
class Models {
    constructor(scene) {
        this.scene = scene;
        this.trainModels = {};
        this.trackModels = {};
        this.stationModels = {};
        this.signalModels = {};

        // Initialize models
        this.initTrainModels();
        this.initTrackModels();
        this.initStationModels();
        this.initSignalModels();
    }

    initTrainModels() {
        const wheelGeometry = new THREE.CylinderGeometry(0.75, 0.75, 0.5, 16);
        const wheelMaterial = new THREE.MeshPhongMaterial({ color: 0x333333 });

        const addWheels = (group, wheelPositions) => {
            wheelPositions.forEach(pos => {
                const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
                wheel.position.set(pos[0], pos[1], pos[2]);
                // Cylinder axis Y -> Z (across the track) so wheels roll along X.
                wheel.rotation.x = Math.PI / 2;
                wheel.castShadow = true;
                wheel.receiveShadow = true;
                wheel.userData.isWheel = true;
                group.add(wheel);
            });
        };

        // Create a simple locomotive model facing +X
        const createLocomotive = () => {
            const group = new THREE.Group();

            const bodyGeometry = new THREE.BoxGeometry(10, 3, 3);
            const bodyMaterial = new THREE.MeshPhongMaterial({ color: 0x3498db });
            const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
            body.position.set(0, 1.5, 0);
            body.castShadow = true;
            body.receiveShadow = true;
            group.add(body);

            const cabinGeometry = new THREE.BoxGeometry(4, 2, 3);
            const cabinMaterial = new THREE.MeshPhongMaterial({ color: 0x2c3e50 });
            const cabin = new THREE.Mesh(cabinGeometry, cabinMaterial);
            cabin.position.set(3, 4.0, 0);
            cabin.castShadow = true;
            cabin.receiveShadow = true;
            group.add(cabin);

            const windowMaterial = new THREE.MeshPhongMaterial({
                color: 0xecf0f1,
                transparent: true,
                opacity: 0.7
            });

            const frontWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1), windowMaterial);
            frontWindow.position.set(5.01, 4.0, 0);
            frontWindow.rotation.y = Math.PI / 2;
            group.add(frontWindow);

            const sideWindowGeometry = new THREE.PlaneGeometry(2, 1);
            const leftWindow = new THREE.Mesh(sideWindowGeometry, windowMaterial);
            leftWindow.position.set(3, 4.0, 1.51);
            group.add(leftWindow);

            const rightWindow = new THREE.Mesh(sideWindowGeometry, windowMaterial);
            rightWindow.position.set(3, 4.0, -1.51);
            rightWindow.rotation.y = Math.PI;
            group.add(rightWindow);

            addWheels(group, [
                [-3.5, 0.75, 1.0], [-1.5, 0.75, 1.0], [1.5, 0.75, 1.0], [3.5, 0.75, 1.0],
                [-3.5, 0.75, -1.0], [-1.5, 0.75, -1.0], [1.5, 0.75, -1.0], [3.5, 0.75, -1.0]
            ]);

            return group;
        };

        // Create a simple passenger car model facing +X
        const createPassengerCar = () => {
            const group = new THREE.Group();

            const bodyGeometry = new THREE.BoxGeometry(12, 3, 3);
            const bodyMaterial = new THREE.MeshPhongMaterial({ color: 0x2ecc71 });
            const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
            body.position.set(0, 1.5, 0);
            body.castShadow = true;
            body.receiveShadow = true;
            group.add(body);

            const windowMaterial = new THREE.MeshPhongMaterial({
                color: 0xecf0f1,
                transparent: true,
                opacity: 0.7
            });
            const windowGeometry = new THREE.PlaneGeometry(1.5, 1);

            for (let i = -4; i <= 4; i += 2) {
                const leftWindow = new THREE.Mesh(windowGeometry, windowMaterial);
                leftWindow.position.set(i, 2.0, 1.51);
                group.add(leftWindow);

                const rightWindow = new THREE.Mesh(windowGeometry, windowMaterial);
                rightWindow.position.set(i, 2.0, -1.51);
                rightWindow.rotation.y = Math.PI;
                group.add(rightWindow);
            }

            addWheels(group, [
                [-4, 0.75, 1.0], [-2, 0.75, 1.0], [2, 0.75, 1.0], [4, 0.75, 1.0],
                [-4, 0.75, -1.0], [-2, 0.75, -1.0], [2, 0.75, -1.0], [4, 0.75, -1.0]
            ]);

            return group;
        };

        this.trainModels.locomotive = createLocomotive();
        this.trainModels.passengerCar = createPassengerCar();
    }

    createStraightTrack(length = 10) {
        const safeLength = Math.max(0.5, Number(length) || 10);
        const group = new THREE.Group();

        // Rails along local X, spaced 2 m apart along Z
        const railGeometry = new THREE.BoxGeometry(safeLength, 0.2, 0.3);
        const railMaterial = new THREE.MeshPhongMaterial({ color: 0x7f8c8d });

        for (const z of [-1, 1]) {
            const rail = new THREE.Mesh(railGeometry, railMaterial);
            rail.position.set(0, 0, z);
            rail.castShadow = true;
            rail.receiveShadow = true;
            group.add(rail);
        }

        // Sleepers (railroad ties)
        const sleeperGeometry = new THREE.BoxGeometry(0.5, 0.1, 3);
        const sleeperMaterial = new THREE.MeshPhongMaterial({ color: 0x5d4037 });
        const sleeperCount = Math.max(1, Math.floor(safeLength));
        for (let i = 0; i < sleeperCount; i++) {
            const sleeper = new THREE.Mesh(sleeperGeometry, sleeperMaterial);
            sleeper.position.set(
                -safeLength / 2 + (i + 0.5) * (safeLength / sleeperCount),
                -0.1,
                0
            );
            sleeper.castShadow = true;
            sleeper.receiveShadow = true;
            group.add(sleeper);
        }

        return group;
    }

    createCurvedTrack(radius = 20, angle = Math.PI / 2, startAngle = 0) {
        const safeRadius = Math.max(0.5, Number(radius) || 20);
        const safeAngle = Math.max(0.01, Math.abs(Number(angle) || Math.PI / 2));
        const safeStart = Number.isFinite(Number(startAngle)) ? Number(startAngle) : 0;
        const group = new THREE.Group();

        const railMaterial = new THREE.MeshPhongMaterial({ color: 0x7f8c8d });
        const railOffsets = [Math.max(0.1, safeRadius - 1), safeRadius + 1];
        const curvePoints = 50;

        for (const railRadius of railOffsets) {
            const curve = new THREE.EllipseCurve(
                0, 0,
                railRadius, railRadius,
                safeStart, safeStart + safeAngle,
                false,
                0
            );
            const points = curve.getPoints(curvePoints).map(p => new THREE.Vector3(p.x, 0, p.y));
            const rail = new THREE.Mesh(
                new THREE.TubeGeometry(
                    new THREE.CatmullRomCurve3(points),
                    curvePoints,
                    0.15,
                    8,
                    false
                ),
                railMaterial
            );
            rail.castShadow = true;
            rail.receiveShadow = true;
            group.add(rail);
        }

        // Sleepers along the arc, oriented radially across the track
        const sleeperMaterial = new THREE.MeshPhongMaterial({ color: 0x5d4037 });
        const sleeperGeometry = new THREE.BoxGeometry(3, 0.1, 0.5);
        const sleeperCount = Math.max(1, Math.floor(safeAngle * safeRadius));
        for (let i = 0; i <= sleeperCount; i++) {
            const sleeperAngle = safeStart + (i / sleeperCount) * safeAngle;
            const sleeper = new THREE.Mesh(sleeperGeometry, sleeperMaterial);
            sleeper.position.set(
                Math.cos(sleeperAngle) * safeRadius,
                -0.1,
                Math.sin(sleeperAngle) * safeRadius
            );
            sleeper.rotation.y = -sleeperAngle;
            sleeper.castShadow = true;
            sleeper.receiveShadow = true;
            group.add(sleeper);
        }

        return group;
    }

    initTrackModels() {
        this.trackModels.straight = this.createStraightTrack();
        this.trackModels.curve = this.createCurvedTrack();
    }

    initStationModels() {
        const createStation = () => {
            const group = new THREE.Group();

            const platform = new THREE.Mesh(
                new THREE.BoxGeometry(20, 0.5, 5),
                new THREE.MeshPhongMaterial({ color: 0xe74c3c })
            );
            platform.position.set(0, 0.25, 3);
            platform.castShadow = true;
            platform.receiveShadow = true;
            group.add(platform);

            const building = new THREE.Mesh(
                new THREE.BoxGeometry(10, 5, 4),
                new THREE.MeshPhongMaterial({ color: 0xecf0f1 })
            );
            building.position.set(0, 2.75, 6);
            building.castShadow = true;
            building.receiveShadow = true;
            group.add(building);

            const roof = new THREE.Mesh(
                new THREE.ConeGeometry(7, 3, 4),
                new THREE.MeshPhongMaterial({ color: 0xc0392b })
            );
            roof.position.set(0, 6.75, 6);
            roof.rotation.y = Math.PI / 4;
            roof.castShadow = true;
            roof.receiveShadow = true;
            group.add(roof);

            const windowMaterial = new THREE.MeshPhongMaterial({
                color: 0x3498db,
                transparent: true,
                opacity: 0.7
            });

            const door = new THREE.Mesh(
                new THREE.PlaneGeometry(2, 3),
                new THREE.MeshPhongMaterial({ color: 0x7f8c8d })
            );
            door.position.set(0, 1.75, 8.01);
            group.add(door);

            const windowGeometry = new THREE.PlaneGeometry(1.5, 1.5);
            for (let i = -3; i <= 3; i += 3) {
                if (i !== 0) {
                    const window = new THREE.Mesh(windowGeometry, windowMaterial);
                    window.position.set(i, 3, 8.01);
                    group.add(window);
                }
            }

            for (let i = -3; i <= 3; i += 3) {
                const leftWindow = new THREE.Mesh(windowGeometry, windowMaterial);
                leftWindow.position.set(-5.01, 3, i + 6);
                leftWindow.rotation.y = Math.PI / 2;
                group.add(leftWindow);

                const rightWindow = new THREE.Mesh(windowGeometry, windowMaterial);
                rightWindow.position.set(5.01, 3, i + 6);
                rightWindow.rotation.y = -Math.PI / 2;
                group.add(rightWindow);
            }

            const sign = new THREE.Mesh(
                new THREE.BoxGeometry(8, 1, 0.2),
                new THREE.MeshPhongMaterial({ color: 0x2c3e50 })
            );
            sign.position.set(0, 5, 8.1);
            sign.castShadow = true;
            sign.receiveShadow = true;
            group.add(sign);

            return group;
        };

        this.stationModels.standard = createStation();
    }

    initSignalModels() {
        const createSignal = () => {
            const group = new THREE.Group();

            const post = new THREE.Mesh(
                new THREE.CylinderGeometry(0.1, 0.1, 5, 8),
                new THREE.MeshPhongMaterial({ color: 0x7f8c8d })
            );
            post.position.set(0, 2.5, 0);
            post.castShadow = true;
            post.receiveShadow = true;
            group.add(post);

            const head = new THREE.Mesh(
                new THREE.BoxGeometry(0.5, 1.2, 0.5),
                new THREE.MeshPhongMaterial({ color: 0x2c3e50 })
            );
            head.position.set(0, 5, 0.3);
            head.castShadow = true;
            head.receiveShadow = true;
            group.add(head);

            const lightGeometry = new THREE.CircleGeometry(0.15, 16);
            const lights = [
                { name: 'redLight', color: 0xe74c3c, y: 5.3, visible: false },
                { name: 'yellowLight', color: 0xf1c40f, y: 5.0, visible: false },
                { name: 'greenLight', color: 0x2ecc71, y: 4.7, visible: true }
            ];
            for (const spec of lights) {
                const light = new THREE.Mesh(
                    lightGeometry,
                    new THREE.MeshBasicMaterial({ color: spec.color })
                );
                light.position.set(0, spec.y, 0.56);
                light.name = spec.name;
                light.visible = spec.visible;
                group.add(light);
            }

            return group;
        };

        this.signalModels.standard = createSignal();
    }

    getTrainModel(type = 'locomotive') {
        if (this.trainModels[type]) {
            return this.trainModels[type].clone();
        }
        return null;
    }

    getTrackModel(type = 'straight', params = {}) {
        if (type === 'straight') {
            return this.createStraightTrack(params.length || 10);
        }
        if (type === 'curve') {
            return this.createCurvedTrack(
                params.radius || 20,
                params.angle || Math.PI / 2,
                params.startAngle || 0
            );
        }
        return null;
    }

    getStationModel(type = 'standard') {
        if (this.stationModels[type]) {
            return this.stationModels[type].clone();
        }
        return null;
    }

    getSignalModel(type = 'standard') {
        if (this.signalModels[type]) {
            return this.signalModels[type].clone();
        }
        return null;
    }
}
