// קווי חניה לבנים דהויים על אספלט רחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-parking-bay-lines',
        order: 307,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(2.2 /* משוער */, 0.003 /* משוער */, 0.1 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
            const mesh = new T.InstancedMesh(geometry, material, 4);
            const m4 = new T.Matrix4();
            m4.makeTranslation(X + 9.6 /* משוער */, 0.0015 /* משוער */, 0 /* משוער */);
            mesh.setMatrixAt(0, m4);
            m4.makeTranslation(X + 9.6 /* משוער */, 0.0015 /* משוער */, 5 /* משוער */);
            mesh.setMatrixAt(1, m4);
            m4.makeTranslation(X + 9.6 /* משוער */, 0.0015 /* משוער */, 10 /* משוער */);
            mesh.setMatrixAt(2, m4);
            m4.makeTranslation(X + 9.6 /* משוער */, 0.0015 /* משוער */, 15 /* משוער */);
            mesh.setMatrixAt(3, m4);
            g = new T.Group();
            g.name = 'lab-haerez-parking-bay-lines';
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
