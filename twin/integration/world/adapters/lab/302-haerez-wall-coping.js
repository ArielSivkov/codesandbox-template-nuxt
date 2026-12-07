// נדבך בטון בראש גדר הגן הנמוכה ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-wall-coping',
        order: 302,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.25 /* משוער */, 0.06 /* משוער */, 6 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xb9b4a9, roughness: 0.85, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 2.4 /* משוער */, 1.03 /* משוער */, -2 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-wall-coping';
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
