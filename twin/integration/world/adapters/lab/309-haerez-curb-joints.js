// מישקי טיט כהים בין אבני השפה ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-curb-joints',
        order: 309,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.012 /* משוער */, 0.15 /* משוער */, 0.16 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x6b6760, roughness: 0.95, metalness: 0 });
            const mesh = new T.InstancedMesh(geometry, material, 12);
            const m4 = new T.Matrix4();
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, -6 /* משוער */);
            mesh.setMatrixAt(0, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, -5 /* משוער */);
            mesh.setMatrixAt(1, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, -4 /* משוער */);
            mesh.setMatrixAt(2, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, -3 /* משוער */);
            mesh.setMatrixAt(3, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, -2 /* משוער */);
            mesh.setMatrixAt(4, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, -1 /* משוער */);
            mesh.setMatrixAt(5, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, 0 /* משוער */);
            mesh.setMatrixAt(6, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, 1 /* משוער */);
            mesh.setMatrixAt(7, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, 2 /* משוער */);
            mesh.setMatrixAt(8, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, 3 /* משוער */);
            mesh.setMatrixAt(9, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, 4 /* משוער */);
            mesh.setMatrixAt(10, m4);
            m4.makeTranslation(X + 3.42 /* משוער */, 0.075 /* משוער */, 5 /* משוער */);
            mesh.setMatrixAt(11, m4);
            g = new T.Group();
            g.name = 'lab-haerez-curb-joints';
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
