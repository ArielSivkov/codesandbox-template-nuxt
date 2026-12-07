// סף אלומיניום לדלת ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-door-threshold',
        order: 277,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.15 /* משוער */, 0.02 /* משוער */, 0.9 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xa8a8a8, roughness: 0.4, metalness: 0.8 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.075 /* משוער */, 0.01 /* משוער */, -4.0 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-door-threshold';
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
