/**
 * Builder.js - Handles interactive track building functionality
 */
class TrackBuilder {
    constructor(scene, track, models) {
        this.scene = scene;
        this.track = track;
        this.models = models;
        this.isActive = false;
        this.buildMode = 'track'; // 'track', 'station', 'signal'
        this.deleteMode = false;

        // For track building
        this.startPoint = null;
        this.endPoint = null;
        this.previewMesh = null;
        this.trackType = 'straight'; // 'straight' or 'curve'

        // For curved tracks
        this.curveCenter = null;
        this.curveRadius = 20;
        this.curveAngle = Math.PI / 2;
        this.curveStartAngle = 0;

        // Last hovered segment (for Delete key)
        this.lastHitSegment = null;

        // UI elements
        this.buildControls = document.getElementById('buildControls');
        this.addTrackBtn = document.getElementById('addTrackBtn');
        this.addStationBtn = document.getElementById('addStationBtn');
        this.addSignalBtn = document.getElementById('addSignalBtn');
        this.deleteBtn = document.getElementById('deleteBtn');
        this.trackTypeBtn = document.getElementById('trackTypeBtn');

        this.initEventListeners();
    }

    initEventListeners() {
        this.addTrackBtn.addEventListener('click', () => this.setBuildMode('track'));
        this.addStationBtn.addEventListener('click', () => this.setBuildMode('station'));
        this.addSignalBtn.addEventListener('click', () => this.setBuildMode('signal'));
        this.deleteBtn.addEventListener('click', () => this.toggleDeleteMode());
        if (this.trackTypeBtn) {
            this.trackTypeBtn.addEventListener('click', () => this.toggleTrackType());
        }

        this.scene.renderer.domElement.addEventListener('click', (event) => this.handleClick(event));
        this.scene.renderer.domElement.addEventListener('mousemove', (event) => this.handleMouseMove(event));

        document.addEventListener('keydown', (event) => {
            if (!this.isActive) return;
            const tag = event.target && event.target.tagName;
            if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

            switch (event.key) {
                case 'Escape':
                    this.cancelCurrentAction();
                    break;
                case 'r':
                case 'R':
                    this.toggleTrackType();
                    break;
                case 'Delete':
                case 'Backspace':
                    if (this.lastHitSegment) {
                        this.deleteSegment(this.lastHitSegment);
                    }
                    break;
            }
        });
    }

    activate() {
        this.isActive = true;
        this.buildControls.classList.add('active');
        this.scene.setFirstPersonMode(false); // Orbit camera is used for building
        this.setBuildMode(this.buildMode);
    }

    deactivate() {
        this.isActive = false;
        this.buildControls.classList.remove('active');
        this.deleteMode = false;
        this.deleteBtn.classList.remove('active');
        this.cancelCurrentAction();
        this.lastHitSegment = null;
    }

    setBuildMode(mode) {
        this.buildMode = mode;
        this.deleteMode = false;
        this.deleteBtn.classList.remove('active');
        this.cancelCurrentAction();

        this.addTrackBtn.classList.toggle('active', mode === 'track');
        this.addStationBtn.classList.toggle('active', mode === 'station');
        this.addSignalBtn.classList.toggle('active', mode === 'signal');
        if (this.trackTypeBtn) {
            this.trackTypeBtn.disabled = mode !== 'track';
            this.updateTrackTypeButton();
        }
    }

    updateTrackTypeButton() {
        if (this.trackTypeBtn) {
            this.trackTypeBtn.textContent = `Track: ${this.trackType === 'curve' ? 'Curve' : 'Straight'} (R)`;
        }
    }

    toggleDeleteMode() {
        this.deleteMode = !this.deleteMode;
        this.cancelCurrentAction();
        this.lastHitSegment = null;

        this.deleteBtn.classList.toggle('active', this.deleteMode);
        this.addTrackBtn.classList.remove('active');
        this.addStationBtn.classList.remove('active');
        this.addSignalBtn.classList.remove('active');
    }

    toggleTrackType() {
        if (this.buildMode !== 'track') return;
        this.trackType = this.trackType === 'straight' ? 'curve' : 'straight';
        this.updateTrackTypeButton();
        this.updatePreview();
    }

    removePreviewMesh() {
        if (!this.previewMesh) return;
        this.scene.scene.remove(this.previewMesh);
        if (this.previewMesh.geometry && this.previewMesh.geometry.dispose) {
            this.previewMesh.geometry.dispose();
        }
        if (this.previewMesh.material && this.previewMesh.material.dispose) {
            this.previewMesh.material.dispose();
        }
        this.previewMesh = null;
    }

    cancelCurrentAction() {
        this.startPoint = null;
        this.endPoint = null;
        this.removePreviewMesh();
    }

    getRaycaster(event) {
        const rect = this.scene.renderer.domElement.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const mouse = new THREE.Vector2(
            ((event.clientX - rect.left) / rect.width) * 2 - 1,
            -((event.clientY - rect.top) / rect.height) * 2 + 1
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, this.scene.camera);
        return raycaster;
    }

    getGroundPoint(raycaster) {
        if (!raycaster) return null;
        const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const point = new THREE.Vector3();
        return raycaster.ray.intersectPlane(groundPlane, point) ? point : null;
    }

    getSegmentAt(raycaster) {
        if (!raycaster) return null;
        const intersects = raycaster.intersectObjects(this.scene.trackGroup.children, true);
        if (!intersects.length) return null;
        return this.track.findSegmentForObject(intersects[0].object);
    }

    deleteSegment(segment) {
        if (!segment) return;
        this.scene.trackGroup.remove(segment.mesh);
        this.track.removeSegment(segment);
        if (this.lastHitSegment === segment) {
            this.lastHitSegment = null;
        }
    }

    rebuildSegment(segment) {
        this.scene.trackGroup.remove(segment.mesh);
        segment.createMesh();
        this.scene.trackGroup.add(segment.mesh);
    }

    handleClick(event) {
        if (!this.isActive) return;

        const raycaster = this.getRaycaster(event);
        const groundPoint = this.getGroundPoint(raycaster);
        if (!groundPoint) return;

        if (this.deleteMode) {
            const segment = this.getSegmentAt(raycaster);
            if (segment) this.deleteSegment(segment);
            return;
        }

        if (this.buildMode === 'track') {
            if (!this.startPoint) {
                this.startPoint = groundPoint.clone();
                this.createPreviewMesh();
                return;
            }

            this.endPoint = groundPoint.clone();
            if (this.startPoint.distanceTo(this.endPoint) < 1) {
                this.cancelCurrentAction();
                return;
            }

            let segment;
            if (this.trackType === 'straight') {
                segment = this.track.addSegment({
                    type: 'straight',
                    startX: this.startPoint.x,
                    startY: this.startPoint.y,
                    startZ: this.startPoint.z,
                    endX: this.endPoint.x,
                    endY: this.endPoint.y,
                    endZ: this.endPoint.z
                });
            } else {
                this.calculateCurveParameters();
                segment = this.track.addSegment({
                    type: 'curve',
                    center: this.curveCenter,
                    radius: this.curveRadius,
                    angle: this.curveAngle,
                    startAngle: this.curveStartAngle
                });
            }
            this.scene.trackGroup.add(segment.mesh);
            this.cancelCurrentAction();
            return;
        }

        // Station / signal placement requires clicking near a track segment
        const segment = this.getSegmentAt(raycaster);
        if (!segment) return;
        const fraction = segment.getFractionAtPoint(groundPoint);

        if (this.buildMode === 'station') {
            segment.stations.push({ name: 'New Station', position: fraction });
        } else if (this.buildMode === 'signal') {
            segment.signals.push({ position: fraction, state: 'green' });
        }
        this.rebuildSegment(segment);
    }

    handleMouseMove(event) {
        if (!this.isActive) return;
        const raycaster = this.getRaycaster(event);

        if (this.deleteMode) {
            this.lastHitSegment = this.getSegmentAt(raycaster);
            return;
        }

        if (!this.startPoint || this.buildMode !== 'track') return;
        const groundPoint = this.getGroundPoint(raycaster);
        if (!groundPoint) return;
        this.endPoint = groundPoint.clone();
        this.updatePreview();
    }

    createPreviewMesh() {
        this.removePreviewMesh();
        const geometry = new THREE.BufferGeometry();
        const material = new THREE.LineBasicMaterial({ color: 0x00ff00 });
        this.previewMesh = new THREE.Line(geometry, material);
        this.scene.scene.add(this.previewMesh);
    }

    updatePreview() {
        if (!this.previewMesh || !this.startPoint) return;

        let points;
        if (this.trackType === 'straight') {
            const end = this.endPoint || this.startPoint;
            points = [this.startPoint.clone(), end.clone()];
        } else if (this.endPoint) {
            this.calculateCurveParameters();
            const curve = new THREE.EllipseCurve(
                this.curveCenter.x, this.curveCenter.z,
                this.curveRadius, this.curveRadius,
                this.curveStartAngle, this.curveStartAngle + this.curveAngle,
                false, 0
            );
            points = curve.getPoints(50).map(p => new THREE.Vector3(p.x, 0, p.y));
        } else {
            points = [this.startPoint.clone(), this.startPoint.clone()];
        }
        this.previewMesh.geometry.setFromPoints(points);
    }

    calculateCurveParameters() {
        if (!this.startPoint || !this.endPoint) return;

        // Semicircle whose diameter is the chord between the two clicks.
        const midpoint = new THREE.Vector3()
            .addVectors(this.startPoint, this.endPoint)
            .multiplyScalar(0.5);
        const distance = this.startPoint.distanceTo(this.endPoint);
        this.curveRadius = Math.max(0.5, distance / 2);
        this.curveCenter = midpoint.clone();
        this.curveStartAngle = Math.atan2(
            this.startPoint.z - this.curveCenter.z,
            this.startPoint.x - this.curveCenter.x
        );
        this.curveAngle = Math.PI;
    }
}
