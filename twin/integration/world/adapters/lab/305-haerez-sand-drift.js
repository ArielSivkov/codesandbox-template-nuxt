// פס חול שהרוח הביאה לשפת הכביש ברחוב הארז (אשדוד ליד הדיונות).
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-sand-drift',
        order: 305,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.35 /* משוער */, 0.004 /* משוער */, 4.0 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xd8c39a, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 4.0 /* משוער */, 0.002 /* משוער */, 4 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-sand-drift';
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
