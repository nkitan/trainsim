class Train {
    constructor(options = {}, models) {
        const num = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

        this.position = new THREE.Vector3(num(options.x, 0), num(options.y, 0), num(options.z, 0));
        this.direction = new THREE.Vector3(1, 0, 0);

        this.speed = Math.max(0, num(options.speed, 0)); // km/h
        this.maxSpeed = Math.max(1, num(options.maxSpeed, 120)); // km/h
        this.acceleration = Math.max(0, num(options.acceleration, 0.5)); // km/h/s
        this.deceleration = Math.max(0, num(options.deceleration, 1.0)); // km/h/s
        this.length = Math.max(1, num(options.length, 20)); // meters
        this.targetSpeed = 0;

        this.isMoving = this.speed > 0;
        this.distanceTraveled = 0; // meters

        this.mass = Math.max(1, num(options.mass, 80000)); // kg
        this.rollingResistance = Math.max(0, num(options.rollingResistance, 0.002));
        this.airResistance = Math.max(0, num(options.airResistance, 0.0005));
        this.wheelRadius = 0.75; // meters

        this.models = models;
        this.trainCars = [];
        this.mesh = new THREE.Group();

        this.createTrain(options.type || 'passenger');
    }

    createTrain(type) {
        while (this.mesh.children.length > 0) {
            this.mesh.remove(this.mesh.children[0]);
        }
        this.trainCars = [];

        const locomotive = this.models.getTrainModel('locomotive');
        if (!locomotive) {
            throw new Error('locomotive model is unavailable');
        }
        this.mesh.add(locomotive);
        this.trainCars.push(locomotive);

        if (type === 'passenger') {
            const carCount = 3;
            for (let i = 0; i < carCount; i++) {
                const car = this.models.getTrainModel('passengerCar');
                if (!car) continue;
                car.position.set(-15 * (i + 1), 0, 0);
                this.mesh.add(car);
                this.trainCars.push(car);
            }
        }

        this.mesh.position.copy(this.position);
        this.mesh.rotation.y = Math.atan2(-this.direction.z, this.direction.x);
    }

    accelerate(targetSpeed) {
        const requested = Number.isFinite(Number(targetSpeed)) ? Number(targetSpeed) : 0;
        this.targetSpeed = Math.max(0, Math.min(requested, this.maxSpeed));
        this.isMoving = this.targetSpeed > 0;
    }

    brake() {
        this.targetSpeed = 0;
    }

    emergencyBrake() {
        this.speed = 0;
        this.targetSpeed = 0;
        this.isMoving = false;
    }

    calculateResistance() {
        const rollingResistanceForce = this.rollingResistance * this.mass * 9.81;
        const speedInMS = this.speed * 1000 / 3600;
        const airResistanceForce = this.airResistance * speedInMS * speedInMS;
        return rollingResistanceForce + airResistanceForce;
    }

    update(deltaTime, track) {
        if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
        const dt = deltaTime / 1000;

        if (this.speed < this.targetSpeed) {
            this.speed = Math.min(this.targetSpeed, this.speed + this.acceleration * dt);
        } else if (this.speed > this.targetSpeed) {
            this.speed = Math.max(this.targetSpeed, this.speed - this.deceleration * dt);
        }

        if (this.speed > 0) {
            const resistanceDeceleration = this.calculateResistance() / this.mass; // m/s^2
            const resistanceDecelerationKmh = resistanceDeceleration * 3.6;
            this.speed = Math.max(0, this.speed - resistanceDecelerationKmh * dt);
        }

        this.speed = Math.max(0, Math.min(this.speed, this.maxSpeed));
        if (this.targetSpeed === 0 && this.speed < 0.001) {
            this.speed = 0;
        }
        this.isMoving = this.speed > 0;

        const speedInMetersPerSecond = this.speed * 1000 / 3600;
        if (speedInMetersPerSecond > 0) {
            const movement = new THREE.Vector3()
                .copy(this.direction)
                .multiplyScalar(speedInMetersPerSecond * dt);
            this.position.add(movement);
            this.distanceTraveled += speedInMetersPerSecond * dt;
        }
        this.mesh.position.copy(this.position);

        this.updateWheelRotation(speedInMetersPerSecond, dt);
        if (track) {
            this.followTrack(track);
        }
    }

    updateWheelRotation(speedInMetersPerSecond, dt) {
        if (speedInMetersPerSecond <= 0) return;
        const rotationSpeed = speedInMetersPerSecond / this.wheelRadius;
        this.trainCars.forEach(car => {
            car.children.forEach(child => {
                if (child.userData && child.userData.isWheel) {
                    if (typeof child.rotateY === 'function') {
                        child.rotateY(rotationSpeed * dt);
                    } else {
                        child.rotation.y += rotationSpeed * dt;
                    }
                }
            });
        });
    }

    followTrack(track) {
        const closestSegment = track.getClosestSegment(this.position);
        if (!closestSegment) return;

        const trackDirection = closestSegment.getDirectionAt(this.position);
        if (!trackDirection) return;
        trackDirection.y = 0;
        if (trackDirection.lengthSq() < 1e-12) return;
        trackDirection.normalize();

        this.direction.lerp(trackDirection, 0.1);
        this.direction.y = 0;
        if (this.direction.lengthSq() < 1e-12) {
            this.direction.copy(trackDirection);
        } else {
            this.direction.normalize();
        }

        // Model faces local +X, so rotate Y to align +X with the track direction.
        this.mesh.rotation.y = Math.atan2(-this.direction.z, this.direction.x);
    }

    getFrontPosition() {
        return new THREE.Vector3()
            .copy(this.position)
            .add(new THREE.Vector3().copy(this.direction).multiplyScalar(5));
    }

    getDriverViewPosition() {
        return new THREE.Vector3()
            .copy(this.position)
            .add(new THREE.Vector3(0, 4, 0))
            .add(new THREE.Vector3().copy(this.direction).multiplyScalar(5.2));
    }
}
