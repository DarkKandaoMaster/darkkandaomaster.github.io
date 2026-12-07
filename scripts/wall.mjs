import { writeFile } from 'node:fs/promises';

const issuesUrl =
  'https://api.github.com/repos/DarkKandaoMaster/darkkandaomaster.github.io/issues?state=closed&per_page=100';
const prefix = '提问：';
const headers = { 'User-Agent': 'site-wall-script' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function request(url) {
  const response = await fetch(url, { headers });
  if (response.status !== 200) throw new Error(`GitHub 返回 HTTP ${response.status}`);
  return response;
}

async function ownerReply(url) {
  let answer;
  while (url) {
    const response = await request(url);
    const comments = await response.json();
    const comment = comments.findLast(({ author_association }) => author_association === 'OWNER');
    if (comment) answer = comment.body;
    url = response.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
  }
  return answer;
}

async function readWall() {
  const issues = await (await request(issuesUrl)).json();
  const notes = [];
  for (const issue of issues) {
    if (
      'pull_request' in issue ||
      !issue.title.startsWith(prefix) ||
      issue.state_reason !== 'completed' ||
      issue.comments <= 0
    ) {
      continue;
    }

    const answer = await ownerReply(issue.comments_url);
    if (answer === undefined) continue;
    const cleanAnswer = answer.trim().replace(/\r?\n(?:[^\S\r\n]*\r?\n)+/g, '\n');
    notes.push({
      q: issue.title.slice(prefix.length).trim(),
      a: Array.from(cleanAnswer).slice(0, 400).join(''),
      n: issue.number,
    });
  }
  return notes;
}

let notes;
try {
  notes = await readWall();
} catch (error) {
  console.warn(`提问墙同步失败，保留现有数据：${error.message}`);
}
if (notes) {
  await writeFile(
    new URL('../assets/data/wall.json', import.meta.url),
    JSON.stringify(notes, null, 2) + '\n',
  );
}
