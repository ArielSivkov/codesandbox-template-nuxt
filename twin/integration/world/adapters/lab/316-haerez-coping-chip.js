// שבר בפינת הנדבך העליון של גדר הגן ברחוב הארז, בטון בהיר חשוף.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-coping-chip',
        order: 316,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.08 /* משוער */, 0.03 /* משוער */, 0.12 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xd4cfc4, roughness: 0.95, metalness: 0 });
            const mesh = new T.InstancedMesh(geometry, material, 1);
            const m4 = new T.Matrix4();
            m4.makeTranslation(X + 2.5 /* משוער */, 1.05 /* משוער */, 0.9 /* משוער */);
            mesh.setMatrixAt(0, m4);
            g = new T.Group();
            g.name = 'lab-haerez-coping-chip';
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
