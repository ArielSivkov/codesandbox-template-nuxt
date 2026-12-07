// לוחית מספר בית על הקיר ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-house-number-plate',
        order: 291,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.02 /* משוער */, 0.15 /* משוער */, 0.2 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x1f4e8c, roughness: 0.4, metalness: 0.1 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.01 /* משוער */, 2.2 /* משוער */, 7.5 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-house-number-plate';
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
