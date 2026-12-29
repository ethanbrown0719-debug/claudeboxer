// Surface-only detailing in rest space, in metres. The skeleton, collision
// capsules, gear anchors and shared shape data always use the original shape.
export function sculptSurface(assets, shape, look) {
  const p = shape.p.slice(), n = shape.n;
  const id = look.id || {}, build = look.bd || {};
  const lean = 1 + .25 * (id.gaunt || 0) - .32 * (id.fat || 0);
  const tone = .65 + .52 * (build.muscle || 0) - .38 * (build.bulk || 0);
  const bias = Math.sin((look.k || 1) * 128 + (id.oval || 0) * 5 + (id.square || 0));
  const bell = t => Math.exp(-t * t);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], a = Math.abs(x), y = p[i+1], z = p[i+2];
    if (y < .90 || y > 1.66) continue;
    let depth = 0;
    if (y > 1.425 && z > .045) {
      const front = Math.min(1, (z - .045) / .044);
      const spot = (u,v,w,h) => bell((a-u)/w) * bell((y-v)/h) * front;
      // Superciliary arch, zygoma, plane below cheekbone and masseter.
      depth += .0024 * spot(.027,1.589 + .10*a,.025,.011)
             + .0018 * spot(.046,1.545,.018,.013)
             - .0020 * lean * spot(.045,1.516,.019,.023)
             + .0018 * spot(.055,1.484,.014,.022)
             + .0017 * spot(0,1.472,.019,.013);
      // The lower orbital rim, infraorbital hollow and cheek transition.
      depth += .0016 * spot(.035,1.556,.025,.005)
             - .0018 * spot(.033,1.548,.021,.006)
             + .0017 * spot(.047,1.540,.018,.014)
             - .0015 * spot(.020-.58*(y-1.53),1.517,.004,.018)
             + .0012 * spot(.009,1.595,.008,.014)
             - .0016 * spot(.004,1.593,.004,.012)
             - .0012 * spot(.061,1.589,.010,.026);
      // Break perfect bilateral symmetry without moving lids or mouth.
      p[i] += bias * .0025 * spot(0,1.551,.013,.021);
      depth += Math.sign(x) * bias * .0012 * spot(.043,1.54,.018,.015);
      p[i+1] += .003 * spot(.044,1.463,.020,.017);
    } else if (y < 1.422) {
      const chest = bell((z-.107)/.073) * bell(a/.183);
      const back = bell((z+.09)/.065);
      // Shallow changes of plane along the collar, sternum, deltoid and scapula.
      depth += tone * chest * (
          .0038 * bell((y-1.315-.16*a)/.014)
        - .0027 * bell((y-1.295-.16*a)/.017)
        - .0035 * bell(a/.012) * bell((y-1.22)/.09)
        - .0031 * bell((y-1.157-.85*(a-.076)**2)/.015)
        - .0029 * bell((a-.154-.32*(y-1.25))/.012) * bell((y-1.27)/.062));
      depth += tone * back * bell((y-1.24)/.118) *
        (.004 * bell((a-.085-.34*(y-1.23))/.042) - .004 * bell(a/.017));
      // Deltoid insertion, biceps and triceps ridges follow the rest arm.
      if (a > .17 && y < 1.36) {
        const along = 1.363-y, lateral = a-.163-.48*along;
        const arm = bell((a-.235)/.107) * bell((y-1.211)/.131);
        const biceps = bell((along-.162)/.073) * bell((lateral+.012)/.042);
        const triceps = bell((along-.147)/.092) * bell((lateral-.020)/.037);
        depth += tone * arm * (
            .0068 * biceps * bell((z-.048)/.039)
          + .0055 * triceps * bell((z+.045)/.044)
          - .0038 * bell((lateral-.056)/.022) * bell((z-.005)/.017)
          - .0029 * bell((along-.103-.5*lateral)/.016) * bell((z-.045)/.046));
        const forearm = a-.294-.39*(1.09-y);
        depth += tone * bell((y-1.023)/.055) *
          (.0039 * bell((forearm-.024)/.025) - .0015 * bell((forearm+.016)/.012));
      }
      depth += .0032 * tone * bell((a-.215)/.047) * bell((y-1.28)/.065);
    }
    for (let j = 0; j < 3; j++) p[i+j] += depth * n[i+j];
  }
  return { ...shape, p, n: assets.normals(p) };
}
