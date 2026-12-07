// לחצן תאורת חדר מדרגות ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-stair-light-button',
        order: 274,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.015 /* משוער */, 0.08 /* משוער */, 0.05 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.5, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.0075 /* משוער */, 1.2 /* משוער */, -3.35 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-stair-light-button';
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
