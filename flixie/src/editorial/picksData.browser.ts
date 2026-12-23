import type { FlixiePick } from './flixiePicks';

// The build embeds the data for this page only. The live reader still
// revalidates published articles and handles new URLs between builds.
const posts: FlixiePick[] = JSON.parse(document.getElementById('flixie-picks')?.textContent ?? '[]');
export default { posts };
