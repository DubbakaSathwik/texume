// Used by: web/01-landing.html, mobile/01-landing.html
// Demo content and simulated delays live here. Replace them with real API calls.
class Screen extends ScreenLogic {
  state = { t: 0, f: 0, fmt: 'md' };
  renderVals() {
    const S = this.state,
      T = [
        { na: 'left' },
        { na: 'center', sa: 'center' },
        { na: 'left', rl: '1.5px solid var(--umber)' },
        { na: 'left', gp: '7px', rl: '1px solid var(--rule-light)' },
        { na: 'left', nb: 'var(--umber)', nc: 'var(--ground)' },
        { na: 'left', dt: 1 },
      ][S.t],
      v = {};
    [0, 1, 2, 3, 4, 5].forEach((i) => {
      v['t' + i] = () => this.setState({ t: i });
      v['a' + i] = S.t === i ? 'true' : 'false';
      v['o' + i] = S.t === i ? '3px var(--gold)' : '1px var(--hairline)';
    });
    Object.assign(v, {
      na: T.na,
      nb: T.nb || 'var(--paper)',
      nc: T.nc || 'var(--ink)',
      sa: T.sa || 'left',
      rl: T.rl || '0 solid transparent',
      gp: T.gp || '16px',
    });
    const when = T.dt
      ? {
          'Weather Desk, live demo': '2026',
          'Web intern, Campus Lab': 'Summer 2026',
          'B.E. Computer Science and IT': '2024 to 2028',
        }
      : {};
    v.secs = [
      [
        'Projects',
        [
          'Weather Desk, live demo',
          'Shows city forecasts from a public API',
          'Saves favourite places for each user',
        ],
      ],
      ['Experience', ['Web intern, Campus Lab', 'Built the event sign-up pages']],
      ['Education', ['B.E. Computer Science and IT']],
      ['Tech stack', ['Python, FastAPI, React, MongoDB']],
    ].map(([t, lines], i) => ({ t, d: i * 0.07 + 's', lines: lines.map((x) => ({ x, w: when[x] || '' })) }));
    const F = [
      [
        'projects',
        'Projects',
        [
          'Weather Desk, live demo',
          'Shows city forecasts from a public API',
          'Saves favourite places for each user',
        ],
        'weather-desk.png',
      ],
      [
        'experience',
        'Experience',
        ['Web intern, Campus Lab', 'Built the event sign-up pages'],
        'offer-letter.pdf',
      ],
      ['education', 'Education', ['B.E. Computer Science and IT', 'Third year'], 'marksheet.pdf'],
      ['certificates', 'Certificates', ['Python basics, Campus Lab'], 'certificate.jpg'],
    ];
    const md = S.fmt === 'md',
      c = F[S.f];
    v.tree = F.map(([b], i) => ({
      n: b + '.' + S.fmt,
      c: '1 attached',
      on: S.f === i ? 'true' : 'false',
      bg: S.f === i ? 'var(--paper)' : 'transparent',
      pick: () => this.setState({ f: i }),
    }));
    v.fname = c[0] + '.' + S.fmt;
    v.src = c[3];
    v.body = md
      ? '# ' + c[1] + '\n\n' + c[2].map((x) => '- ' + x).join('\n')
      : c[1].toUpperCase() + '\n\n' + c[2].join('\n');
    v.md = () => this.setState({ fmt: 'md' });
    v.txt = () => this.setState({ fmt: 'txt' });
    v.mdBg = md ? 'var(--paper)' : 'transparent';
    v.txtBg = md ? 'transparent' : 'var(--paper)';
    return v;
  }
}

mountScreen(Screen);
