import { Card } from '../ui';

/** Version 1 : la rubrique existe, les souvenirs photo arrivent en version 2. */
export default function Souvenirs() {
  return (
    <div className="page">
      <p className="eyebrow">Notre carnet</p>
      <h1 className="display">Souvenirs</h1>
      <Card dark>
        <p className="title-serif light">Arrive dans la version 2</p>
        <p className="small soft">Journal photo classé par journée, défi photo du jour, collection « Les Sables du Monde », puis la cérémonie de fin de voyage avec l’affiche, la page de passeport et le magazine PDF.</p>
      </Card>
    </div>
  );
}
