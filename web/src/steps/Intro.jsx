// Вводная часть пакета. Движок только подаёт данные и запоминает место.
import PackIntro from '@pack/intro.jsx';
import { Loading, useLoad } from '../ui.jsx';
export default function Intro(p) { const { data, error } = useLoad('/intro'); return data ? <PackIntro data={data} {...p} /> : <Loading error={error} />; }
