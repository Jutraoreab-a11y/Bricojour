// Section « 4 problèmes » juste après le héros : ce que veut le client, ses chances seul,
// le délai et les sacrifices, et la réponse de FABRICO à chacun. Fond sombre (charte FAUCON).
const CSS = ".fq{--fq-acc:#fb923c}.fq{background:#0b0b10;color:#f4f4f5;padding:72px 20px;font-family:inherit}.fq *{box-sizing:border-box}.fq-in{max-width:1120px;margin:0 auto}.fq-k{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--fq-acc);font-weight:700;margin:0}.fq h2{font-size:clamp(26px,3.4vw,38px);line-height:1.15;margin:10px 0 32px;color:#fff;font-weight:700;max-width:760px}.fq-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}.fq-c{background:#15151c;border:1px solid #26262f;border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:14px}.fq-n{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:700;color:#fff}.fq-n span{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;background:var(--fq-acc);color:#0b0b10;font-size:13px}.fq-p{font-size:14px;line-height:1.55;color:#a1a1aa;margin:0}.fq-r{margin:auto 0 0;padding-top:14px;border-top:1px solid #26262f;font-size:14px;line-height:1.55;color:#f4f4f5}.fq-r b{color:var(--fq-acc)}";
const TITRE = "Ce que vous voulez, et ce que ça coûte d'y arriver seul.";
const CARTES = [
  {
    "t": "Ce que vous voulez",
    "p": "Que la fuite, l'étagère ou la prise soit réglée, aujourd'hui.",
    "r": "Un bricoleur passe chez vous dans la journée."
  },
  {
    "t": "Vos chances d'y arriver seul",
    "p": "Trouver seul un bricoleur disponible et sérieux, au pied levé : presque impossible.",
    "r": "Chaque bricoleur est vérifié avant d'intervenir."
  },
  {
    "t": "Le délai",
    "p": "Des devis, des relances, plusieurs jours d'attente.",
    "r": "Cassé ce matin, réparé aujourd'hui."
  },
  {
    "t": "Les sacrifices",
    "p": "Un prix flou et une journée bloquée à attendre.",
    "r": "Un prix fixe, connu à l'avance."
  }
];

export default function Promesse() {
  return (
    <section className="fq" aria-labelledby="fq-titre">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="fq-in">
        <p className="fq-k">Le problème</p>
        <h2 id="fq-titre">{TITRE}</h2>
        <div className="fq-g">
          {CARTES.map((c, i) => (
            <div className="fq-c" key={c.t}>
              <div className="fq-n"><span>{i + 1}</span>{c.t}</div>
              <p className="fq-p">{c.p}</p>
              <p className="fq-r"><b>Avec FABRICO :</b> {c.r}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
