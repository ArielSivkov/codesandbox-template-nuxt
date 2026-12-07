// תיבות דואר על הקיר ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-mailbox-cluster',
        order: 292,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.25 /* משוער */, 0.6 /* משוער */, 0.8 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.5, metalness: 0.6 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.125 /* משוער */, 1.2 /* משוער */, -9.5 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-mailbox-cluster';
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
