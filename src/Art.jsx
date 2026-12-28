import React from 'react'
import { devices } from './catalog.mjs'

const gradients = {
  pearl: ['#ffffff', '#ecf0f6', '#c4cfde'],
  face: ['#f7faff', '#c9d3de', '#b5bfcd'],
  edge: ['#b7c4d5', '#75849a'],
  graphite: ['#596579', '#384355', '#1c2435'],
  black: ['#3d495a', '#1f2938', '#101929'],
  side: ['#343e4e', '#0f1521'],
  steel: ['#8597af', '#60788c', '#40556b'],
  navy: ['#456078', '#253549', '#23304a'],
  blue: ['#82dcff', '#329dff', '#224dca'],
  screen: ['#65c7ff', '#4075ec', '#263bb3'],
  gray: ['#adbaca', '#7d8ca2', '#535f75'],
  cable: ['#65768d', '#25334b'],
  disk: ['#fff', '#f5f8fb', '#dbe4ef'],
  apedge: ['#c2cbd8', '#8495aa', '#c9d1df'],
}
const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i))
const g = (id) => 'url(#ink-' + id + ')'
export function Paint() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }} id="paint">
      <defs>
        {Object.entries(gradients).map(([id, colors]) => (
          <linearGradient
            id={'ink-' + id}
            key={id}
            x1="0%"
            y1="0%"
            x2={id === 'apedge' ? '100%' : '68%'}
            y2={id === 'apedge' ? '0%' : '100%'}
          >
            {colors.map((c, i) => (
              <stop key={i} stopColor={c} offset={i / (colors.length - 1)} />
            ))}
          </linearGradient>
        ))}
      </defs>
    </svg>
  )
}
function Ports({ x, y, rows = 1, count = 8, step = 7.2, h = 5.4 }) {
  return (
    <g>
      {times(rows, (r) => (
        <g key={r} transform={'translate(' + x + ' ' + (y + r * (h + 1.4)) + ')'}>
          {times(count, (i) => (
            <g key={i} transform={'translate(' + i * step + ' 0)'}>
              <rect
                width={step - 0.8}
                height={h}
                rx=".6"
                fill="#111824"
                stroke="#8793a1"
                strokeWidth=".48"
              />
              <rect x={1} y={1.2} width={step - 2.8} height={h - 2} fill="#222e3f" />
              <path
                d={'M1 ' + (h - 1) + 'h' + (step - 3)}
                stroke="#978059"
                strokeWidth=".66"
                strokeDasharray=".55 .38"
              />
              {i % 3 !== 1 && (
                <rect
                  x=".45"
                  y=".3"
                  width="1.5"
                  height="1"
                  rx=".35"
                  fill={i % 4 === 0 ? '#ffcd5a' : '#6bf596'}
                />
              )}
            </g>
          ))}
        </g>
      ))}
    </g>
  )
}
function Box({ kind }) {
  const light = ['silver', 'ms', 'forti', 'lite', 'udm'].includes(kind)
  const sw = ['ms', 'aruba', 'cat', 'ex', 'og'].includes(kind)
  const accent = {
    og: '#ff6829',
    ex: '#91d538',
    srx: '#92d229',
    silver: '#3cae99',
    cat: '#49c7dd',
    ms: '#4bd6ad',
    aruba: '#ff932d',
    quantum: '#e52474',
    forti: '#da473a',
    pa: '#e5bc45',
    udm: '#3ca5f5',
    lite: '#3482ee',
    router: '#6fcdff',
  }[kind]
  const top = light
    ? 'pearl'
    : ['cat', 'ex', 'srx'].includes(kind)
      ? 'steel'
      : kind === 'pa'
        ? 'gray'
        : 'graphite'
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path
        d="M3 31 34 7 137 17 107 42Z"
        stroke={light ? '#b0bece' : '#4f6072'}
        strokeWidth=".95"
        fill={g(top)}
      />
      <path
        d="M107 41 137 17V37L107 62Z"
        stroke={light ? '#899aae' : '#263041'}
        strokeWidth="1"
        fill={g(light ? 'edge' : 'side')}
      />
      <path d="M5 30 35 8 135 17" fill="none" stroke="white" strokeOpacity=".55" />
      <path d="M3.6 31 107 41.6 136.5 17.5" fill="none" stroke="#fff" strokeOpacity=".35" />
      <g transform="matrix(1 .1 -1.24 1 34 7)" fill={light ? '#99a7b8' : '#151f30'}>
        {times(10, (i) => (
          <rect key={i} x={73 + 2 * i} y="3.2" width=".9" height="6.5" rx=".45" opacity=".42" />
        ))}
        {kind === 'silver' || kind === 'cat' ? (
          <g transform="translate(41 11)" fill={light ? '#8498aa' : '#cedce6'}>
            {[2, 4, 6, 4, 2, 4, 6, 4, 2].map((h, i) => (
              <rect x={i * 2.3} key={i} y={3 - h / 2} width="1.1" height={h} rx=".5" />
            ))}
          </g>
        ) : kind === 'quantum' ? (
          <g>
            <circle cx="51" cy="12" r="5.9" fill="#df266f" />
            <path d="M48 15V10H54V15H52V12H50V15Z" fill="white" />
          </g>
        ) : kind === 'router' ? (
          <path
            d="M38 12H60M49 5V19M40 9L36 12 40 15M58 9L62 12 58 15"
            stroke="white"
            fill="none"
            strokeWidth="2"
          />
        ) : (
          <path d="M41 12H59" stroke={light ? '#92a6ba' : '#a5b2c4'} strokeWidth="2.4" opacity=".65" />
        )}
      </g>
      <g transform="matrix(1 -.82 0 1 107 42)" fill="#0b1526" opacity=".46">
        {times(9, (i) => (
          <rect key={i} x={5 + i * 2.3} y="6" width="1.1" height="7" rx=".4" />
        ))}
      </g>
      <g transform="matrix(1 .1 0 1 3 31)">
        <rect
          width="104"
          height="20.3"
          rx="1.6"
          fill={g(light ? 'face' : kind === 'cat' ? 'navy' : 'black')}
          stroke={light ? '#9baaba' : '#1b2635'}
          strokeWidth=".85"
        />
        <path d="M1 .6H103" stroke="#fff" opacity=".4" />
        {kind === 'quantum' && <path d="M1 2.4H103" stroke={accent} strokeWidth="2.6" />}
        {kind === 'udm' || kind === 'lite' ? (
          <>
            <rect x="4" y="3" rx="2" width="15" height="14" fill="#2b3851" />
            <circle cx="11.5" cy="10" r="4" fill="none" stroke="#47ccff" strokeWidth="1.4" />
          </>
        ) : (
          <>
            <rect x="4" y="5" width={sw ? 10 : 14} rx=".8" height="2.4" fill={accent} />
            {times(sw ? 3 : 5, (i) => (
              <circle key={i} cx={5 + i * 2.9} cy={12.8} r="1" fill={i % 2 ? '#42536a' : '#3ee595'} />
            ))}
          </>
        )}
        {sw ? (
          <>
            <Ports x={18} y={3.5} rows={2} count={12} step={5.5} h={5.6} />
            <Ports x={87} y={3.5} rows={2} count={2} step={7.4} h={5.6} />
          </>
        ) : kind === 'quantum' ? (
          <>
            <Ports x={24} y={8} count={2} />
            <Ports x={42} y={5} rows={2} count={4} step={8} h={6} />
            <rect x="77" y="5" width="23" height="12" rx="1" fill="#171d28" stroke="#444e64" />
            {times(6, (i) => (
              <path d={'M' + (81 + i * 3) + ' 8v6'} stroke="#3e4857" key={i} />
            ))}
          </>
        ) : (
          <>
            <Ports x={25} y={6.3} count={8} step={7.3} h={7.4} />
            <Ports x={86} y={6.3} count={2} step={7.3} h={7.4} />
          </>
        )}
      </g>
    </g>
  )
}
function AP({ round }) {
  return round ? (
    <g>
      <path d="M17 44C17 13 111 13 111 44V57C111 92 17 92 17 57Z" fill={g('apedge')} />
      <ellipse cx="64" cy="44" rx="47" ry="27" fill={g('disk')} stroke="#b6c4d5" strokeWidth="1.2" />
      <ellipse
        cx="64"
        cy="42"
        rx="21"
        ry="11.5"
        fill="none"
        stroke="#67acfa"
        strokeWidth="5"
        opacity=".28"
      />
      <ellipse cx="64" cy="42" rx="21" ry="11.5" fill={g('disk')} stroke="#268fff" strokeWidth="2.3" />
    </g>
  ) : (
    <g>
      <path
        d="M10 52V64Q11 71 19 74L68 86Q76 87 82 83L114 55Q118 51 117 44L115 34Z"
        fill={g('edge')}
        stroke="#98a9c0"
      />
      <path
        d="M12 49 46 19Q50 15 59 17L110 28Q121 31 114 40L81 71Q76 76 66 73L17 62Q5 59 12 49Z"
        fill={g('disk')}
        stroke="#a9bace"
        strokeWidth="1.4"
      />
      <g transform="matrix(1 .22 -1 .95 57 40)" fill="#90a1b6">
        {[3, 5, 8, 5, 3, 5, 8, 5, 3].map((h, i) => (
          <rect key={i} x={i * 2} y={4 - h / 2} width="1.2" height={h} rx=".6" />
        ))}
      </g>
      <path d="M52 76.5 63 79" stroke="#33efbc" strokeWidth="3.2" strokeLinecap="round" />
    </g>
  )
}
function Server() {
  return (
    <g transform="translate(4 1)">
      {times(3, (i) => (
        <g key={i} transform={'translate(0 ' + (2 - i) * 24 + ')'}>
          <path d="M15 19 43 3 108 10 80 27Z" fill={g('steel')} />
          <path d="M80 27 108 10V32L80 49Z" fill={g('side')} />
          <g transform="matrix(1 .12 0 1 15 19)">
            <rect width="65" height="22" rx="2" fill={g('navy')} stroke="#182231" />
            <path d="M1 1H64" stroke="#8693a8" />
            <rect x="4" y="5" width="39" height="12" rx="1.5" fill="#182534" />
            {times(7, (k) => (
              <rect key={k} x={7 + k * 5} y="7" width="3.4" height="8" rx="1" fill="#55647a" />
            ))}
            <circle cx="50" cy="11" r="2.5" fill="#4cf4a7" />
            <circle cx="58" cy="11" r="2.5" fill="#49b3ff" />
          </g>
        </g>
      ))}
    </g>
  )
}
function Monitor() {
  return (
    <g>
      <path d="M36 88 60 80 92 85 67 96 36 92Z" fill={g('gray')} />
      <path d="M55 63V85L72 88 77 84V65" fill={g('edge')} />
      <g transform="matrix(1 .117 0 1 12 4)">
        <path d="m3 0 6-3H99Q105-3 105 3V57L100 63Z" fill="#78859a" />
        <rect width="101" height="64" rx="4.2" fill="#253147" />
        <rect x="4" y="4" width="93" height="53" rx="1.6" fill={g('screen')} />
        <path d="M4 50Q24 50 48 27T97 12V57H4Z" fill="#75d1fa" opacity=".68" />
        <path d="M4 57C38 57 56 22 97 17V57Z" fill={g('screen')} />
        <path d="M31 57Q64 54 97 30V57Z" fill="#1345b6" opacity=".72" />
        <circle cx="51" cy="60" r="1" fill="#aaa" />
      </g>
    </g>
  )
}
function Printer() {
  return (
    <g strokeLinejoin="round">
      <path d="M18 37 43 21 111 31V77L90 93 18 83Z" fill={g('edge')} stroke="#9babbc" />
      <path d="M18 37 43 21 111 31 89 49Z" fill={g('pearl')} stroke="#b3c1d0" />
      <path d="M26 36 42 26 98 34 82 44Z" fill="#374558" />
      <path d="M33 34 36 3 89 10 86 41Z" fill="#fff" stroke="#b0bdcd" strokeWidth="1.5" />
      <path d="m43 14 34 4m-34 2 31 4m-32 2 21 3" stroke="#b3c4da" strokeWidth="2" />
      <path d="M18 37 90 48V92L18 83Z" fill={g('face')} stroke="#a2afc2" />
      <path d="M18 37 90 48V61L18 51Z" fill={g('graphite')} />
      <circle cx="25" cy="45" r="2.3" fill="#55f3bb" />
      <path d="M62 47 81 50V56L62 53Z" fill="#45b8ff" />
      <path d="M25 59 83 67V83L25 75Z" fill="#303a50" />
      <path d="m30 67 48 7-14 17-49-8Z" fill="#fcfdff" stroke="#bbc9d9" />
      <path d="M90 48 111 31V44L90 61Z" fill="#202a40" />
    </g>
  )
}
function Other({ kind }) {
  if (kind === 'cloud')
    return (
      <path
        d="M31 81C-1 79 4 43 27 41C28 10 75 2 86 35C119 25 137 80 99 81Z"
        stroke="#72a1d4"
        fill={g('disk')}
        strokeWidth="2"
      />
    )
  if (kind === 'camera')
    return (
      <g>
        <path d="M23 58H108V22H23Z" fill={g('face')} />
        <path d="M66 49V80H40V92H89V80H77V49Z" fill={g('gray')} />
        <ellipse cx="26" cy="40" rx="17" ry="21" fill={g('navy')} />
        <circle cx="26" cy="40" r="10" fill={g('screen')} />
      </g>
    )
  return (
    <g transform="matrix(1 .12 -.25 1 31 4)">
      <rect width="82" height="77" rx="7" fill={g('graphite')} />
      <rect x="30" y="8" width="43" height="22" fill={g('blue')} />
      {times(12, (i) => (
        <rect
          key={i}
          x={32 + (i % 3) * 14}
          y={35 + Math.floor(i / 3) * 9}
          width="10"
          height="6"
          rx="2"
          fill="#b5c8d6"
        />
      ))}
      <rect x="4" y="2" width="21" height="71" fill={g('black')} rx="7" />
    </g>
  )
}
export function Art({ type }) {
  const kind = devices[type].art
  const art = {
    tower: (
      <g strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="64" cy="88" rx="33" ry="8" fill={g('face')} />
        <path
          d="M42 88 64 23 86 88 50 64H78L42 88M64 23V87"
          stroke={g('navy')}
          strokeWidth="5"
          fill="none"
        />
        <circle cx="64" cy="22" r="8" fill="#6654ee" />
        {[1, 1.6].map((scale) => (
          <path
            key={scale}
            transform={'translate(64 23) scale(' + scale + ')'}
            d="M-14 -11 Q-25 1 -14 13 M14 -11 Q25 1 14 13"
            stroke="#3884da"
            strokeWidth="3"
            fill="none"
          />
        ))}
      </g>
    ),
    u6: <AP round />,
    mr: <AP />,
    server: <Server />,
    computer: <Monitor />,
    printer: <Printer />,
    camera: <Other kind={kind} />,
    phone: <Other kind={kind} />,
    cloud: <Other kind={kind} />,
  }[kind]
  return (
    <svg
      aria-hidden="true"
      className={'hardware ' + (art ? 'endpoint' : 'appliance')}
      viewBox={art ? '0 0 128 100' : '0 0 140 70'}
    >
      {art || <Box kind={kind} />}
    </svg>
  )
}
export function Cord({ media: m }) {
  const optical = !!m.optic
  return (
    <svg viewBox="0 0 60 40" aria-hidden="true" className="hardware">
      <path
        d="M4 33C16 33 22 17 33 17"
        fill="none"
        stroke={m.color}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <rect x="28" y="10" width="14" height="14" rx="3" fill={m.color} />
      <path d="M32 12V22M35 12V22" stroke="#fff" opacity=".42" />
      <rect
        x="40"
        y="9"
        width="14"
        height="16"
        rx="1"
        fill={optical ? '#657a9a' : '#dce6f1'}
        stroke="#98aabe"
      />
      {optical ? (
        <path d="M53 13H59M53 21H59" stroke="#8996ae" strokeWidth="3" />
      ) : (
        <>
          <path d="M41 8 36 3 49 7V10" stroke="#8d9bae" fill="none" />
          <path d="M48 12H54M48 15H54M48 18H54M48 21H54" stroke="#cf962b" strokeWidth="1.5" />
        </>
      )}
    </svg>
  )
}
