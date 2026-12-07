// פס חלודה על האספלט ליד תעלת ניקוז ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-drain-rust-streak',
        order: 321,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.15 /* משוער */, 0.003 /* משוער */, 0.5 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x7a4b2c, roughness: 0.95, metalness: 0 });
            material.polygonOffset = true;
            material.polygonOffsetFactor = -2;
            material.polygonOffsetUnits = -2;
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 3.9 /* משוער */, 0.0015 /* משוער */, -16 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-drain-rust-streak';
            g.add(mesh);
            if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
            else world.scene.add(g);
        },
        dispose: function () {
            if (!g) return;
            if (g.parent) g.parent.remove(g);
            g.traverse(function (c) {
                if (c.isMesh) {
                    c.geometry.dispose();
                    c.material.dispose();
                }
            });
            g = null;
        }
    });
}());
