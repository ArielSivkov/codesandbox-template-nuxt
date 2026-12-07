// פינה שבורה באבן שפה ברחוב הארז, חושפת אגרגט בהיר.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-curb-chip',
        order: 304,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.12 /* משוער */, 0.08 /* משוער */, 0.15 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xc9c3b6, roughness: 0.95, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 3.42 /* משוער */, 0.12 /* משוער */, -7.5 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-curb-chip';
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
