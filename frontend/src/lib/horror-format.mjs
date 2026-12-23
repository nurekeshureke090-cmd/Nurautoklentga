/** Metadata-only screen for illustrated horror candidates, not visual verification. */
export function isLikelyIllustratedHorror(video) {
  const title = String(video?.title || '').normalize('NFKC').toLocaleLowerCase();
  const channel = String(video?.channelTitle || video?.videoOwnerChannelTitle || '').normalize('NFKC').toLocaleLowerCase();
  const text = `${title} ${channel}`;
  // Whole words avoid matching "game" inside unrelated words. Explicitly reject
  // gaming, CGI and live action even when they also use the word animation.
  if (/(?:^|[^\p{L}\p{N}])(?:roblox|minecraft|gameplay|gaming|gameplays|3\s*[- ]?d|cgi|live[ -]action|live[ -]stream|livestream|real footage|found footage|pel[ií]cula|videojuego|videojuegos)(?=$|[^\p{L}\p{N}])/u.test(text)) return false;
  return /(?:^|[^\p{L}\p{N}])(?:2\s*[- ]?d|animated|animation|animations|animate|cartoon|cartoons|animaci[oó]n|animado|animada|animados|animadas|dibujos animados|historieta|historietas)(?=$|[^\p{L}\p{N}])/u.test(text);
}
