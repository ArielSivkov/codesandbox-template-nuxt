// פס כהה של תעלת תשתית שמולאה מחדש לרוחב האספלט ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-road-repair-trench',
        order: 323,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(4 /* משוער */, 0.003 /* משוער */, 0.6 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x232322, roughness: 0.9, metalness: 0 });
            material.polygonOffset = true;
            material.polygonOffsetFactor = -2;
            material.polygonOffsetUnits = -2;
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 6.4 /* משוער */, 0.0015 /* משוער */, -26 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-road-repair-trench';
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
