// גבעול עשב בסדק ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-weed-tuft',
        order: 285,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.12 /* משוער */, 0.08 /* משוער */, 0.12 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x5f7a3a, roughness: 0.9, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.3 /* משוער */, 0.04 /* משוער */, 8.5 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-weed-tuft';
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
