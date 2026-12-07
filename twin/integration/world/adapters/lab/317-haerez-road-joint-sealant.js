// קו איטום זפת שחור בסדק באספלט של רחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-road-joint-sealant',
        order: 317,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.015 /* משוער */, 0.003 /* משוער */, 4 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x141414, roughness: 0.6, metalness: 0 });
            material.polygonOffset = true;
            material.polygonOffsetFactor = -2;
            material.polygonOffsetUnits = -2;
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 6.8 /* משוער */, 0.0015 /* משוער */, 18 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-road-joint-sealant';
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
