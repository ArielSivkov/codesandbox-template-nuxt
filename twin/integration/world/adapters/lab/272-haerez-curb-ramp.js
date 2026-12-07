// הנמכת שפה בטון ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-curb-ramp',
        order: 272,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(1.0 /* משוער */, 0.06 /* משוער */, 1.4 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x9a958c, roughness: 0.95, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 2.6 /* משוער */, 0.03 /* משוער */, -6.2 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-curb-ramp';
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
