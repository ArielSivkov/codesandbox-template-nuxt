// סימוני ריסוס כתומים של איתור תשתיות על אספלט רחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-utility-locate-paint',
        order: 313,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.05 /* משוער */, 0.003 /* משוער */, 0.6 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xe0702a, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
            const mesh = new T.InstancedMesh(geometry, material, 3);
            const m4 = new T.Matrix4();
            m4.makeTranslation(X + 5 /* משוער */, 0.0015 /* משוער */, 2 /* משוער */);
            mesh.setMatrixAt(0, m4);
            m4.makeTranslation(X + 5 /* משוער */, 0.0015 /* משוער */, 3.2 /* משוער */);
            mesh.setMatrixAt(1, m4);
            m4.makeTranslation(X + 5 /* משוער */, 0.0015 /* משוער */, 4.4 /* משוער */);
            mesh.setMatrixAt(2, m4);
            g = new T.Group();
            g.name = 'lab-haerez-utility-locate-paint';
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
