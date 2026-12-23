// Textes juridiques. À FAIRE VALIDER PAR UN AVOCAT avant la mise en ligne.
// Les informations de la société viennent des variables d'environnement (voir src/lib/launch.ts).
//  - {{cle}}      : remplacé par l'information société correspondante ;
//  - [[ ... ]]    : passage affiché seulement si toutes ses {{cles}} sont renseignées ;
//  - { when }     : paragraphe affiché seulement avec ('insured') ou sans ('uninsured') contrat d'assurance.

export const TERMS_VERSION = '2026-10-31'

export type LegalParagraph = string | string[] | { when: 'insured' | 'uninsured'; text: string }
export type LegalSection = { h: string; p: LegalParagraph[] }
export type LegalDoc = { title: string; sections: LegalSection[] }

export const LEGAL_DOCS: Record<'mentions' | 'conditions' | 'confidentialite', LegalDoc> = {
  "mentions": {
    "title": "Mentions légales",
    "sections": [
      {
        "h": "Éditeur du service",
        "p": [
          "Le service Fabrico est édité par {{societe}}, {{forme}}[[ au capital de {{capital}}]], dont le siège social est situé {{siege}}.",
          "Immatriculation : {{rcs}}.",
          "[[Numéro de TVA intracommunautaire : {{tva}}.]]",
          "Contact : {{email}}, {{telephone}}.",
          "Directeur de la publication : {{directeur}}."
        ]
      },
      {
        "h": "Hébergement",
        "p": [
          "Application, base de données et fichiers hébergés par Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Allemagne, sur un serveur situé à Helsinki (Finlande), dans l’Union européenne.",
          "Paiements traités par Stripe Payments Europe, Limited, 1 Grand Canal Street Lower, Grand Canal Dock, Dublin, D02 H210, Irlande."
        ]
      },
      {
        "h": "Médiation de la consommation",
        "p": [
          "En cas de litige non résolu avec notre service client, vous pouvez saisir gratuitement le médiateur de la consommation : {{mediateur}}."
        ]
      },
      {
        "h": "Propriété intellectuelle",
        "p": [
          "La marque, le logo, les textes et l’interface de Fabrico sont protégés. Toute reproduction sans autorisation écrite est interdite. Les photos déposées par les utilisateurs restent leur propriété ; ils nous autorisent à les utiliser uniquement pour le fonctionnement du service."
        ]
      }
    ]
  },
  "conditions": {
    "title": "Conditions générales d’utilisation et de vente",
    "sections": [
      {
        "h": "1. Objet",
        "p": [
          "Fabrico met en relation des particuliers (les clients) avec des bricoleurs indépendants vérifiés (les intervenants) pour de petits travaux réalisés le jour même. Les présentes conditions s’appliquent à toute utilisation du service et à toute réservation.",
          "Fabrico est une place de marché : elle met en relation clients et intervenants et facilite le paiement entre eux. La prestation de travaux est réalisée par l’intervenant. Fabrico n’effectue aucune déclaration fiscale ou sociale pour le compte de ses utilisateurs, qui restent chacun responsables de leurs propres obligations."
        ]
      },
      {
        "h": "2. Comment les missions sont proposées",
        "p": [
          "Une demande est envoyée aux intervenants qui remplissent toutes ces conditions : identité vérifiée, catégorie de travaux débloquée, disponibilité déclarée et adresse dans leur zone d’intervention. La mission est attribuée au premier intervenant qui l’accepte.",
          "Aucun intervenant ne paie pour être mieux placé. Le classement ne dépend d’aucune rémunération."
        ]
      },
      {
        "h": "3. Travaux proposés",
        "p": [
          "Seuls ces petits travaux à bas risque peuvent être réservés :",
          [
            "Sols et parquet : lame décollée, plinthes, petite réparation.",
            "Plomberie de surface : joint, siphon, flexible, robinet.",
            "Fixation et montage : meuble, étagère, tringle, support TV.",
            "Électricité cosmétique : luminaire, prise, interrupteur remplacé à l’identique."
          ],
          "Le gros œuvre, le gaz, le tableau électrique et les travaux en hauteur sont exclus. L’intervenant peut refuser sur place un travail qui sort de ce cadre ou présente un risque."
        ]
      },
      {
        "h": "4. Prix",
        "p": [
          "Main-d’œuvre : 25 € de l’heure, décomptée au quart d’heure, avec un minimum facturé d’une heure par intervention.",
          "Frais de service et de mise en relation : 20 % du montant de la main-d’œuvre, ajoutés au prix payé par le client.",
          "Commission de service Fabrico : 20 % du montant de la main-d’œuvre, retenus sur la somme reversée à l’intervenant.",
          "Matériel imprévu : le matériel acheté par l’intervenant pendant l’intervention est refacturé au prix exact du ticket, sans frais, sur présentation d’une photo du justificatif.",
          "{{regime_tva}}."
        ]
      },
      {
        "h": "5. Réservation et paiement",
        "p": [
          "À la réservation, un montant maximum est bloqué sur votre carte bancaire : durée maximale de la catégorie, frais compris, plus une marge pour le matériel imprévu. Ce montant n’est pas débité.",
          "Seul le montant réel est débité, au moment où vous validez la fin de l’intervention. Le reste de l’empreinte est libéré automatiquement.",
          "Si aucun intervenant n’accepte votre demande dans les 4 heures, elle est annulée et votre carte est libérée sans frais.",
          "Les paiements sont traités par Stripe. Fabrico n’a jamais accès à votre numéro de carte."
        ]
      },
      {
        "h": "6. Fin d’intervention et validation",
        "p": [
          "En fin de chantier, l’intervenant indique le temps réellement passé et, le cas échéant, le matériel imprévu avec sa photo. Vous recevez un récapitulatif.",
          "Glisser pour payer vaut acceptation de l’ensemble du récapitulatif, matériel compris. Les lignes de matériel ne peuvent pas être refusées une par une.",
          "En cas de désaccord, utilisez « Signaler un problème » au lieu de valider. Le paiement reste bloqué et notre équipe vous répond sous {{delai_litige}}."
        ]
      },
      {
        "h": "7. Annulation et droit de rétractation",
        "p": [
          "Vous pouvez annuler gratuitement depuis l’application tant qu’aucun intervenant n’a accepté votre demande : l’empreinte bancaire est aussitôt libérée. Une fois la demande acceptée, contactez-nous à {{email}} pour l’annuler ; Fabrico ne facture pas de frais d’annulation.",
          "Vous disposez en principe d’un délai de rétractation de 14 jours. En réservant, vous demandez expressément que l’intervention ait lieu le jour même, avant la fin de ce délai.",
          "Une fois l’intervention entièrement réalisée, vous ne pouvez plus exercer ce droit (article L221-28 du Code de la consommation). Si vous vous rétractez pendant l’intervention, seule la partie déjà réalisée est due (article L221-25)."
        ]
      },
      {
        "h": "8. Engagements du client",
        "p": [
          "Vous décrivez le problème de façon exacte, donnez accès au lieu d’intervention à l’heure prévue et garantissez des conditions de travail sûres. Vous êtes présent ou représenté par une personne majeure pendant l’intervention."
        ]
      },
      {
        "h": "9. Intervenants",
        "p": [
          "Pour recevoir des missions, l’intervenant fait vérifier son identité et ses coordonnées bancaires par Stripe et dépose au moins deux photos de réalisations par catégorie. Fabrico examine ces photos avant de débloquer la catégorie.",
          "L’intervenant est libre de se déclarer disponible ou non et d’accepter ou de refuser chaque mission, sans exclusivité ni obligation de volume.",
          "L’intervenant est seul responsable de ses obligations fiscales et sociales : il s’engage, lors de son inscription, à déclarer les revenus perçus via la plateforme conformément à la réglementation en vigueur (informations sur impots.gouv.fr et urssaf.fr). Fabrico ne réalise aucune déclaration pour son compte et ne demande pas de numéro SIRET pour s’inscrire.",
          "Comme la loi l’impose aux plateformes (article 242 bis du Code général des impôts), Fabrico informe l’intervenant de ses obligations, lui adresse chaque année un récapitulatif des sommes perçues et transmet ce récapitulatif à l’administration fiscale.",
          "Le versement intervient par Stripe après validation du client : main-d’œuvre facturée moins la commission de service Fabrico (20 %), plus la totalité du matériel imprévu.",
          "Un compte est suspendu automatiquement si la note moyenne passe sous 4 sur 5, à partir de cinq avis reçus. L’intervenant peut contester cette suspension auprès de {{email}}."
        ]
      },
      {
        "h": "10. Avis",
        "p": [
          "Seuls le client et l’intervenant d’une mission terminée peuvent laisser un avis sur cette mission, une seule fois. Les avis ne sont pas modérés avant publication ; ils peuvent être retirés s’ils sont injurieux, diffamatoires ou sans lien avec la mission."
        ]
      },
      {
        "h": "11. Assurance",
        "p": [
          {
            "when": "insured",
            "text": "Les interventions réservées sur Fabrico sont couvertes par une assurance responsabilité civile professionnelle souscrite auprès de {{assureur}}, contrat n° {{contrat}}, dans la limite de {{plafond}}. Tout dommage doit être signalé à {{email}} dans les 48 heures."
          },
          {
            "when": "uninsured",
            "text": "Fabrico ne souscrit pas d’assurance couvrant les interventions. Chaque intervenant répond des dommages qu’il cause dans le cadre de son intervention et est invité à disposer de sa propre assurance responsabilité civile."
          },
          {
            "when": "uninsured",
            "text": "En cas de dommage, signalez-le à {{email}} dans les 48 heures : nous transmettons les informations utiles à l’intervenant concerné et suspendons le paiement le temps d’examiner la situation."
          }
        ]
      },
      {
        "h": "12. Messagerie",
        "p": [
          "Une messagerie s’ouvre entre le client et l’intervenant dès l’acceptation de la mission. Elle se ferme 48 heures après la fin de l’intervention. N’y échangez pas de coordonnées bancaires.",
          "Pour la sécurité de chacun, les numéros de téléphone, adresses e-mail et coordonnées bancaires écrits dans la messagerie sont automatiquement masqués."
        ]
      },
      {
        "h": "13. Paiement exclusivement via Fabrico",
        "p": [
          "Toute intervention obtenue grâce à Fabrico est réservée et payée sur Fabrico, y compris si le client et l’intervenant se recontactent pour une nouvelle intervention dans les 12 mois.",
          "Pour le client, un paiement en dehors de la plateforme fait perdre toutes les protections du service : paiement bloqué jusqu’à validation, traitement des litiges, avis vérifiés et points de fidélité.",
          "Pour l’intervenant, solliciter ou accepter un paiement en dehors de la plateforme pour un client rencontré via Fabrico est un manquement aux présentes conditions : il peut entraîner la suspension puis la fermeture du compte."
        ]
      },
      {
        "h": "14. Programme de fidélité",
        "p": [
          "Chaque intervention payée sur Fabrico rapporte au client 1 point par euro payé, hors matériel. Les points sont crédités à la validation de l’intervention.",
          "Dès 100 points, le client peut utiliser une réduction de 10 % sur la main-d’œuvre et les frais de service de sa prochaine intervention ; 100 points sont alors déduits. Le matériel n’est pas concerné. La réduction est prise en charge par Fabrico et ne modifie pas la somme versée à l’intervenant.",
          "Les points n’ont pas de valeur monétaire : ils ne sont ni remboursables, ni échangeables contre de l’argent, ni cessibles. Une intervention annulée ou remboursée ne rapporte pas de points.",
          "Fabrico peut faire évoluer ou arrêter le programme en prévenant les clients au moins 30 jours à l’avance ; une réduction déjà débloquée reste utilisable pendant ce délai."
        ]
      },
      {
        "h": "15. Responsabilité",
        "p": [
          "L’intervenant est responsable de la bonne exécution des travaux. Fabrico est responsable du bon fonctionnement de la mise en relation et du paiement. Fabrico ne pourra être tenue responsable d’une indisponibilité temporaire du service due à une maintenance ou à un cas de force majeure."
        ]
      },
      {
        "h": "16. Modification des conditions",
        "p": [
          "Ces conditions peuvent évoluer. La version applicable est celle acceptée au moment de la réservation. Toute modification importante est signalée dans l’application."
        ]
      },
      {
        "h": "17. Litiges",
        "p": [
          "Les présentes conditions sont soumises au droit français. En cas de litige, contactez d’abord {{email}}. À défaut de solution, vous pouvez saisir gratuitement le médiateur de la consommation : {{mediateur}}."
        ]
      }
    ]
  },
  "confidentialite": {
    "title": "Politique de confidentialité",
    "sections": [
      {
        "h": "Responsable du traitement",
        "p": [
          "{{societe}}, {{siege}}. Pour toute question sur vos données : {{dpo}}."
        ]
      },
      {
        "h": "Données collectées",
        "p": [
          [
            "Compte : adresse e-mail, nom, téléphone.",
            "Demande d’intervention : adresse, position GPS de l’adresse, description et photos du problème.",
            "Intervenants : identité et coordonnées bancaires (vérifiées et conservées par Stripe), photos de réalisations, point de départ et zone d’intervention, disponibilité.",
            "Échanges : messages et photos envoyés dans la messagerie (numéros de téléphone, e-mails et coordonnées bancaires y sont masqués automatiquement), avis.",
            "Paiement : référence de transaction. Votre numéro de carte est traité uniquement par Stripe.",
            "Notifications : identifiant technique de l’appareil si vous activez les alertes.",
            "Programme de fidélité : historique de vos points et des réductions utilisées."
          ]
        ]
      },
      {
        "h": "Pourquoi et sur quelle base",
        "p": [
          [
            "Exécuter le service que vous demandez (mise en relation, paiement, messagerie) : contrat.",
            "Tenir la comptabilité et transmettre à l’administration fiscale les informations que la loi impose aux plateformes : obligation légale.",
            "Prévenir la fraude, assurer la sécurité et la qualité du service, y compris la suspension des comptes mal notés : intérêt légitime.",
            "Envoyer des notifications et utiliser votre position : consentement, retirable à tout moment dans les réglages de votre appareil."
          ]
        ]
      },
      {
        "h": "Qui reçoit vos données",
        "p": [
          "L’intervenant qui accepte votre mission reçoit votre nom, l’adresse exacte et les photos. Avant acceptation, les intervenants alertés ne voient que le code postal, la ville et la distance.",
          "Nos prestataires techniques : Stripe (paiement et vérification d’identité), Google (connexion à votre compte, si vous la choisissez, et envoi des e-mails de service), Hetzner (hébergement et base de données, dans l’Union européenne).",
          {
            "when": "insured",
            "text": "Notre assureur, en cas de sinistre."
          },
          "L’administration fiscale, pour les seules informations que la loi impose aux plateformes de transmettre (article 242 bis du CGI).",
          "Certains prestataires sont établis aux États-Unis. Les transferts sont encadrés par les clauses contractuelles types de la Commission européenne ou le Data Privacy Framework."
        ]
      },
      {
        "h": "Durée de conservation",
        "p": [
          [
            "Compte : tant qu’il est actif, puis 3 ans après la dernière connexion.",
            "Messages de la messagerie : 12 mois après la fermeture de la conversation.",
            "Photos des demandes et justificatifs de matériel : 3 ans, pour le traitement d’éventuels litiges.",
            "Pièces comptables et données de facturation : 10 ans (obligation légale)."
          ]
        ]
      },
      {
        "h": "Vos droits",
        "p": [
          "Vous pouvez accéder à vos données, les rectifier, les effacer, en limiter l’utilisation, vous y opposer ou les récupérer dans un format lisible. Écrivez à {{dpo}}. Nous répondons sous un mois.",
          "Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la CNIL (cnil.fr)."
        ]
      },
      {
        "h": "Cookies et stockage local",
        "p": [
          "Fabrico utilise uniquement des cookies nécessaires à la connexion à votre compte, et un stockage local pour retenir si vous avez fermé la proposition d’installation. Aucun cookie publicitaire ni de mesure d’audience n’est déposé, c’est pourquoi aucune bannière de consentement ne s’affiche."
        ]
      },
      {
        "h": "Sécurité",
        "p": [
          "Les échanges sont chiffrés. L’accès aux données est limité par des règles strictes : chacun ne voit que ce qui concerne ses propres missions."
        ]
      }
    ]
  }
}
