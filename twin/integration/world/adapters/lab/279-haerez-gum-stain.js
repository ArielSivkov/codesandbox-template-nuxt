// כתם מסטיק על המדרכה ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-gum-stain',
        order: 279,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.05 /* משוער */, 0.002 /* משוער */, 0.05 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x3c3a36, roughness: 1, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 1.8 /* משוער */, 0.001 /* משוער */, -2.5 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-gum-stain';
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
