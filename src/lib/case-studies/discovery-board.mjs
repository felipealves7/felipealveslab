// The flow board on /work/baggage-discovery reads data/aviation-platform/discovery-board.json.
// These helpers check that record and build the board's links, so the page never types a Figma URL by hand.

const FILE_KEY = /^[0-9A-Za-z]{22,128}$/;

/** The board's links: one file, opening on one section, on Figma's own hosts. */
export function boardLinks(data) {
  const f = data.figma;
  if (!FILE_KEY.test(f.fileKey)) throw new Error(`not a Figma file key: ${f.fileKey}`);
  const board = new URL(f.boardUrl);
  const embed = new URL(f.embedUrl);
  if (board.origin !== 'https://www.figma.com' || board.pathname !== `/board/${f.fileKey}`) {
    throw new Error(`boardUrl must open /board/${f.fileKey} on www.figma.com`);
  }
  if (embed.origin !== 'https://embed.figma.com' || embed.pathname !== `/board/${f.fileKey}`) {
    throw new Error(`embedUrl must be embed.figma.com/board/${f.fileKey}`);
  }
  if (!embed.searchParams.get('embed-host')) throw new Error('embedUrl needs embed-host, the one required parameter');
  for (const u of [board, embed]) {
    if (u.searchParams.get('node-id') !== f.startNode) throw new Error(`${u.origin} link must open on node ${f.startNode}`);
  }
  if (!f.frameOrigins.includes(embed.origin)) throw new Error('frameOrigins must include the embed origin');
  return { board: board.href, embed: embed.href };
}

/** Throws if the record breaks a rule the page relies on; returns true otherwise. */
export function checkBoard(data) {
  if (!/\bredrawn\b/i.test(data.label) || !/\bsimplified\b/i.test(data.label)) {
    throw new Error('the label must say the board is redrawn and simplified');
  }
  boardLinks(data);
  const ids = new Set();
  for (const s of data.stills) {
    if (!/^\/assets\/case-studies\/aviation\/discovery-[a-z]+\.webp$/.test(s.src)) throw new Error(`unexpected image path: ${s.src}`);
    if (!Number.isInteger(s.width) || !Number.isInteger(s.height) || s.width < 1 || s.height < 1) {
      throw new Error(`${s.src} needs its width and height in pixels`);
    }
    if (!/^\d+-\d+$/.test(s.node)) throw new Error(`${s.src} must name the board section it shows`);
    if (!s.title || !s.alt || s.alt.length < 80) throw new Error(`${s.src} needs a title and a full alt text`);
    ids.add(s.id);
  }
  if (ids.size !== data.stills.length) throw new Error('each still needs its own id');
  if (!data.stills.some((s) => s.node === data.figma.startNode)) throw new Error('the embed must open on a section that has a still');
  return true;
}
