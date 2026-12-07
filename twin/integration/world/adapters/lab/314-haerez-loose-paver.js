// אבן משתלבת רופפת ומוגבהת מעט במדרכת רחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-loose-paver',
        order: 314,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.2 /* משוער */, 0.06 /* משוער */, 0.1 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x9d978c, roughness: 0.9, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 1 /* משוער */, 0.035 /* משוער */, -10 /* משוער */);
            mesh.rotation.z = 0.06 /* משוער */;
            g = new T.Group();
            g.name = 'lab-haerez-loose-paver';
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
