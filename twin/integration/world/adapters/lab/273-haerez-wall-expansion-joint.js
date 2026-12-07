// תפר התפשטות אנכי ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-wall-expansion-joint',
        order: 273,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.003 /* משוער */, 3.0 /* משוער */, 0.02 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x6b675f, roughness: 0.9, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.0015 /* משוער */, 1.5 /* משוער */, 2.2 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-wall-expansion-joint';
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
