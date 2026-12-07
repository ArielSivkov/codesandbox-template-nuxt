// טבעת תיקון אספלט כהה סביב מכסה הביוב של lab/111 ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-manhole-patch-ring',
        order: 306,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(1.1 /* משוער */, 0.003 /* משוער */, 1.1 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x2f2f2e, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 6.3 /* משוער */, 0.1215 /* משוער */, 15 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-manhole-patch-ring';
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
