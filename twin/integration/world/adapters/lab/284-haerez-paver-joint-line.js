// קו תפר בין אבני ריצוף ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-paver-joint-line',
        order: 284,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(2 /* משוער */, 0.003 /* משוער */, 0.01 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x55524a, roughness: 1, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 1 /* משוער */, 0.0015 /* משוער */, -8 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-paver-joint-line';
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
