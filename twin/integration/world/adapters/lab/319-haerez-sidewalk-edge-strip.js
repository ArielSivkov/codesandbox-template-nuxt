// פס שוליים מבטון אפור בין אבני המדרכה לגדר הגן ברחוב הארז.
// טיוטת מודל ענן (qwen2.5-coder), נסקרה ותוקנה ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-sidewalk-edge-strip',
        order: 319,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.12 /* משוער */, 0.003 /* משוער */, 10 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xa8a398, roughness: 0.9, metalness: 0 });
            material.polygonOffset = true;
            material.polygonOffsetFactor = -2;
            material.polygonOffsetUnits = -2;
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 0.06 /* משוער */, 0.002 /* משוער */, -20 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-sidewalk-edge-strip';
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
