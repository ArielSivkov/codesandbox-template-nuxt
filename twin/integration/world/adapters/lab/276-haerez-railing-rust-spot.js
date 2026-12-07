// כתם חלודה מתחת למעקה ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-railing-rust-spot',
        order: 276,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.002 /* משוער */, 0.06 /* משוער */, 0.08 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x8a4a2a, roughness: 1, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.001 /* משוער */, 4.0 /* משוער */, 0.2 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-railing-rust-spot';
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
