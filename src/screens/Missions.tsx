import { Card } from '../ui';

/** Version 1 : la rubrique existe, le jeu complet arrive en version 2. */
export default function Missions() {
  return (
    <div className="page">
      <p className="eyebrow">L’aventure</p>
      <h1 className="display">Missions et défis</h1>
      <Card dark>
        <p className="title-serif light">Arrive dans la version 2</p>
        <p className="small soft">Missions par familles (Exploration, Complicité, Culture, Dépassement de soi, Délire, Spiritualité), points d’expérience, niveaux, badges, coffres et trophées.</p>
        <p className="tiny soft">Les points ne seront jamais attribués sans validation de votre part, et une seule fois par mission.</p>
      </Card>
    </div>
  );
}
