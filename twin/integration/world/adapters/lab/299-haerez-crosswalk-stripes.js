// מעבר חצייה (זברה) לבן על אספלט רחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-crosswalk-stripes',
        order: 299,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.5 /* משוער */, 0.003 /* משוער */, 3.0 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
            const mesh = new T.InstancedMesh(geometry, material, 6);
            const m4 = new T.Matrix4();
            for (let i = 0; i < 6; i++) {
                m4.makeTranslation(X + 3.75 /* משוער */ + i * 1.0 /* משוער */, 0.0015 /* משוער */, -14 /* משוער */);
                mesh.setMatrixAt(i, m4);
            }
            g = new T.Group();
            g.name = 'lab-haerez-crosswalk-stripes';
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
