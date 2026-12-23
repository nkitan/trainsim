function toVector3(value, fallback = { x: 0, y: 0, z: 0 }) {
    if (value && typeof value.x === 'number') {
        return new THREE.Vector3(value.x, value.y || 0, value.z || 0);
    }
    if (Array.isArray(value)) {
        return new THREE.Vector3(value[0] || 0, value[1] || 0, value[2] || 0);
    }
    return new THREE.Vector3(fallback.x || 0, fallback.y || 0, fallback.z || 0);
}

function clamp01(value) {
    return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

class TrackSegment {
    constructor(options = {}, models) {
        this.type = options.type === 'curve' ? 'curve' : 'straight';
        this.models = models;
        this.stations = Array.isArray(options.stations) ? options.stations.slice() : [];
        this.signals = Array.isArray(options.signals) ? options.signals.slice() : [];
        this.mesh = null;

        if (this.type === 'straight') {
            this.start = new THREE.Vector3(
                options.startX || 0, options.startY || 0, options.startZ || 0
            );
            this.end = new THREE.Vector3(
                options.endX ?? 10, options.endY || 0, options.endZ || 0
            );
            const span = this.start.distanceTo(this.end);
            this.length = Math.max(0.01, span || options.length || 10);
            this.center = null;
            this.radius = 0;
            this.angle = 0;
            this.startAngle = 0;
        } else {
            this.center = toVector3(options.center);
            this.radius = Math.max(0.5, Number(options.radius) || 20);
            this.angle = Math.max(0.01, Math.abs(Number(options.angle) || Math.PI / 2));
            this.startAngle = Number.isFinite(Number(options.startAngle))
                ? Number(options.startAngle)
                : 0;
            this.length = this.radius * this.angle;
            this.start = this.getPointAt(0);
            this.end = this.getPointAt(1);
        }

        this.createMesh();
    }

    getPointAt(fraction) {
        const t = clamp01(fraction);
        if (this.type === 'straight') {
            return new THREE.Vector3().lerpVectors(this.start, this.end, t);
        }
        const theta = this.startAngle + t * this.angle;
        return new THREE.Vector3(
            this.center.x + this.radius * Math.cos(theta),
            this.center.y,
            this.center.z + this.radius * Math.sin(theta)
        );
    }

    getFractionAtPoint(position) {
        if (this.type === 'straight') {
            const line = new THREE.Line3(this.start, this.end);
            const closestPoint = new THREE.Vector3();
            line.closestPointToPoint(position, true, closestPoint);
            return clamp01(this.start.distanceTo(closestPoint) / this.length);
        }

        const toPoint = new THREE.Vector3().subVectors(position, this.center);
        const theta = Math.atan2(toPoint.z, toPoint.x);
        let delta = theta - this.startAngle;
        while (delta <= -Math.PI) delta += Math.PI * 2;
        while (delta > Math.PI) delta -= Math.PI * 2;
        return clamp01(delta / this.angle);
    }

    getDirectionAt(position) {
        if (this.type === 'straight') {
            const direction = new THREE.Vector3().subVectors(this.end, this.start);
            if (direction.lengthSq() < 1e-12) return new THREE.Vector3(1, 0, 0);
            return direction.normalize();
        }

        const theta = this.startAngle + this.getFractionAtPoint(position) * this.angle;
        return new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta)).normalize();
    }

    getDirectionAtFraction(fraction) {
        return this.getDirectionAt(this.getPointAt(fraction));
    }

    getClosestPointOnCurve(position) {
        if (this.type === 'straight') {
            const line = new THREE.Line3(this.start, this.end);
            const closestPoint = new THREE.Vector3();
            line.closestPointToPoint(position, true, closestPoint);
            return closestPoint;
        }
        return this.getPointAt(this.getFractionAtPoint(position));
    }

    isPointOnTrack(position, threshold = 2) {
        const closestPoint = this.getClosestPointOnCurve(position);
        return position.distanceTo(closestPoint) <= threshold;
    }

    createMesh() {
        // Wrapper stays at the origin so stations/signals can use world coordinates.
        this.mesh = new THREE.Group();
        this.mesh.userData.trackSegment = this;

        let trackMesh;
        if (this.type === 'straight') {
            trackMesh = this.models.getTrackModel('straight', { length: this.length });
            const direction = new THREE.Vector3().subVectors(this.end, this.start);
            if (direction.lengthSq() < 1e-12) {
                direction.set(1, 0, 0);
            } else {
                direction.normalize();
            }
            const midpoint = new THREE.Vector3()
                .addVectors(this.start, this.end)
                .multiplyScalar(0.5);
            trackMesh.position.copy(midpoint);
            trackMesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction);
        } else {
            trackMesh = this.models.getTrackModel('curve', {
                radius: this.radius,
                angle: this.angle,
                startAngle: this.startAngle
            });
            trackMesh.position.copy(this.center);
        }
        trackMesh.userData.trackGeometry = true;
        this.mesh.add(trackMesh);

        this.addStations();
        this.addSignals();
    }

    addStations() {
        this.stations.forEach(station => {
            const stationModel = this.models.getStationModel();
            if (!stationModel) return;
            const fraction = clamp01(station.position);
            const point = this.getPointAt(fraction);
            const direction = this.getDirectionAtFraction(fraction);
            stationModel.position.copy(point);
            stationModel.rotation.y = Math.atan2(-direction.z, direction.x);
            this.mesh.add(stationModel);
        });
    }

    addSignals() {
        this.signals.forEach(signal => {
            const signalModel = this.models.getSignalModel();
            if (!signalModel) return;
            const fraction = clamp01(signal.position);
            const point = this.getPointAt(fraction);
            const direction = this.getDirectionAtFraction(fraction);
            signalModel.position.copy(point);
            signalModel.rotation.y = Math.atan2(-direction.z, direction.x);

            const redLight = signalModel.getObjectByName('redLight');
            const yellowLight = signalModel.getObjectByName('yellowLight');
            const greenLight = signalModel.getObjectByName('greenLight');
            if (redLight && yellowLight && greenLight) {
                redLight.visible = signal.state === 'red';
                yellowLight.visible = signal.state === 'yellow';
                greenLight.visible = signal.state === 'green';
            }

            this.mesh.add(signalModel);
        });
    }
}

class Track {
    constructor(options = {}, models) {
        this.segments = [];
        this.models = models;

        if (!options.segments) {
            this.generateDefaultTrack();
        } else {
            options.segments.forEach(segmentOptions => {
                this.addSegment(segmentOptions);
            });
        }
    }

    generateDefaultTrack() {
        // Connected straight -> quarter curve -> straight layout
        this.addSegment({
            type: 'straight',
            startX: -100, startY: 0, startZ: 0,
            endX: 100, endY: 0, endZ: 0,
            stations: [
                { name: 'Central Station', position: 0.25 }
            ],
            signals: [
                { position: 0.9, state: 'green' }
            ]
        });

        this.addSegment({
            type: 'curve',
            center: new THREE.Vector3(100, 0, 20),
            radius: 20,
            angle: Math.PI / 2,
            startAngle: -Math.PI / 2,
            signals: [
                { position: 0.5, state: 'green' }
            ]
        });

        this.addSegment({
            type: 'straight',
            startX: 120, startY: 0, startZ: 20,
            endX: 120, endY: 0, endZ: 120,
            stations: [
                { name: 'North Station', position: 0.7 }
            ],
            signals: [
                { position: 0.95, state: 'red' }
            ]
        });
    }

    addSegment(options) {
        const segment = new TrackSegment(options, this.models);
        this.segments.push(segment);
        return segment;
    }

    removeSegment(segment) {
        const index = this.segments.indexOf(segment);
        if (index !== -1) {
            this.segments.splice(index, 1);
        }
    }

    findSegmentForObject(object) {
        let current = object;
        while (current) {
            if (current.userData && current.userData.trackSegment) {
                return current.userData.trackSegment;
            }
            current = current.parent;
        }
        return null;
    }

    getClosestSegment(position) {
        let closestSegment = null;
        let closestDistance = Infinity;

        this.segments.forEach(segment => {
            const closestPoint = segment.getClosestPointOnCurve(position);
            const distance = position.distanceTo(closestPoint);
            if (distance < closestDistance) {
                closestDistance = distance;
                closestSegment = segment;
            }
        });

        return closestSegment;
    }

    getNextSignal(position, direction) {
        const currentSegment = this.getClosestSegment(position);
        if (!currentSegment) return null;

        let closestSignal = null;
        let closestDistance = Infinity;

        currentSegment.signals.forEach(signal => {
            const fraction = clamp01(signal.position);
            const signalPosition = currentSegment.getPointAt(fraction);
            const toSignal = new THREE.Vector3().subVectors(signalPosition, position);
            if (toSignal.dot(direction) <= 0) return;

            const distance = position.distanceTo(signalPosition);
            if (distance < closestDistance) {
                closestDistance = distance;
                closestSignal = {
                    position: signalPosition,
                    state: signal.state,
                    distance: distance
                };
            }
        });

        return closestSignal;
    }
}
