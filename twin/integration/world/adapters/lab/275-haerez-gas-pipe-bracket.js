// תופסן צינור גז צהוב ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-gas-pipe-bracket',
        order: 275,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.05 /* משוער */, 0.03 /* משוער */, 0.04 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xd4b020, roughness: 0.6, metalness: 0.6 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.025 /* משוער */, 1.8 /* משוער */, 3.0 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-gas-pipe-bracket';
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
