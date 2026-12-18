/** Store name as a wordmark: a leading run of capitals goes heavy, the rest light ("VALLE" + "tech"). */
export function Wordmark({ name }: { name: string }) {
  const match = /^(\p{Lu}{2,})(\p{Ll}.*)$/u.exec(name.trim());
  if (!match) return <span className="font-extrabold">{name}</span>;
  return (
    <span>
      <span className="font-extrabold">{match[1]}</span>
      <span className="font-light">{match[2]}</span>
    </span>
  );
}
