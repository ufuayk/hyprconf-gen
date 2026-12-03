(function (root) {
    'use strict';

    const HyprGen = (root.HyprGen = root.HyprGen || {});

    /**
     * Numerically integrate damped spring motion (mass, stiffness, dampening)
     * from x=0 toward target=1 over duration T using sub-stepped RK4.
     */
    function sampleSpringMotion(mass, stiffness, dampening, steps, duration) {
        const m = Math.max(0.05, Number(mass) || 1);
        const k = Math.max(0.5, Number(stiffness) || 80);
        const c = Math.max(0.1, Number(dampening) || 16);
        const T = duration || 1.4;
        const N = steps || 120;
        const dt = T / N;

        let x = 0;
        let v = 0;
        const samples = [{ t: 0, x: 0 }];

        const accel = (pos, vel) => (k * (1 - pos) - c * vel) / m;

        // Sub-step 4x per sample for crisp stability even with stiff springs
        const sub = 4;
        const h = dt / sub;
        for (let i = 1; i <= N; i++) {
            for (let s = 0; s < sub; s++) {
                const k1x = v;
                const k1v = accel(x, v);
                const k2x = v + 0.5 * h * k1v;
                const k2v = accel(x + 0.5 * h * k1x, k2x);
                const k3x = v + 0.5 * h * k2v;
                const k3v = accel(x + 0.5 * h * k2x, k3x);
                const k4x = v + h * k3v;
                const k4v = accel(x + h * k3x, k4x);

                x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
                v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
            }
            samples.push({ t: i / N, x });
        }
        return samples;
    }

    /**
     * Draw either a Bezier curve or a Spring physics curve on a high-DPI HTML5 canvas.
     */
    function drawCurveCanvas(canvas, curveObj) {
        if (!canvas || !canvas.getContext) return;
        const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
        const cssW = canvas.clientWidth || 104;
        const cssH = canvas.clientHeight || 104;
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
            canvas.width = Math.round(cssW * dpr);
            canvas.height = Math.round(cssH * dpr);
        }

        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cssW, cssH);

        const padX = 12;
        const padY = 18;
        const plotW = cssW - padX * 2;
        const plotH = cssH - padY * 2;

        // Subtle grid & baseline
        ctx.strokeStyle = '#27272a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX, padY);
        ctx.lineTo(padX + plotW, padY);
        ctx.moveTo(padX, padY + plotH);
        ctx.lineTo(padX + plotW, padY + plotH);
        ctx.stroke();

        // Diagonal linear reference for bezier, target line for spring
        const isSpring = curveObj && curveObj.type === 'spring';
        ctx.strokeStyle = 'rgba(113, 113, 122, 0.35)';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        if (isSpring) {
            ctx.moveTo(padX, padY);
            ctx.lineTo(padX + plotW, padY);
        } else {
            ctx.moveTo(padX, padY + plotH);
            ctx.lineTo(padX + plotW, padY);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        if (isSpring) {
            const samples = sampleSpringMotion(curveObj.mass, curveObj.stiffness, curveObj.dampening, 100, 1.4);
            ctx.strokeStyle = '#e4e4e7';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            samples.forEach((pt, idx) => {
                const px = padX + pt.t * plotW;
                const py = padY + plotH - pt.x * plotH;
                if (idx === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            });
            ctx.stroke();
        } else {
            const pts = (curveObj && curveObj.points) || [[0.25, 0.1], [0.25, 1.0]];
            const x1 = Number(pts[0]?.[0] ?? 0.25);
            const y1 = Number(pts[0]?.[1] ?? 0.1);
            const x2 = Number(pts[1]?.[0] ?? 0.25);
            const y2 = Number(pts[1]?.[1] ?? 1.0);

            // Control point tangent stems
            ctx.strokeStyle = 'rgba(161, 161, 170, 0.35)';
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.moveTo(padX, padY + plotH);
            ctx.lineTo(padX + x1 * plotW, padY + plotH - y1 * plotH);
            ctx.moveTo(padX + plotW, padY);
            ctx.lineTo(padX + x2 * plotW, padY + plotH - y2 * plotH);
            ctx.stroke();
            ctx.setLineDash([]);

            // Cubic bezier stroke
            ctx.strokeStyle = '#e4e4e7';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(padX, padY + plotH);
            for (let t = 0; t <= 1.0001; t += 0.02) {
                const mt = 1 - t;
                const bx = 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t;
                const by = 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t;
                ctx.lineTo(padX + bx * plotW, padY + plotH - by * plotH);
            }
            ctx.stroke();

            // Control dots
            ctx.fillStyle = '#e4e4e7';
            [[x1, y1], [x2, y2]].forEach(([cx, cy]) => {
                ctx.beginPath();
                ctx.arc(padX + cx * plotW, padY + plotH - cy * plotH, 3, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        ctx.restore();
    }

    HyprGen.sampleSpringMotion = sampleSpringMotion;
    HyprGen.drawCurveCanvas = drawCurveCanvas;
})(typeof globalThis !== 'undefined' ? globalThis : window);
