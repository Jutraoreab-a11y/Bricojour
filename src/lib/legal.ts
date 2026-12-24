// Textes juridiques. À FAIRE VALIDER PAR UN AVOCAT avant la mise en ligne.
// Les informations de la société viennent des variables d'environnement (voir src/lib/launch.ts).
//  - {{cle}}      : remplacé par l'information société correspondante ;
//  - [[ ... ]]    : passage affiché seulement si toutes ses {{cles}} sont renseignées ;
//  - { when }     : paragraphe affiché seulement avec ('insured') ou sans ('uninsured') contrat d'assurance.

export const TERMS_VERSION = '2026-12-24T18:00:00+01:00'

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
          "Le site et le service Fabrico sont édités par [[{{nom_commercial}}, nom commercial de ]]{{societe}}, {{forme}}[[ au capital de {{capital}}]].",
          "Adresse de l’établissement : {{siege}}.",
          "Immatriculation : {{rcs}}[[, SIRET {{siret}}]][[, code APE {{ape}}]].",
          "[[Numéro de TVA intracommunautaire : {{tva}}.]]",
          "[[{{regime_tva}}.]]",
          "Contact : {{email}}[[, {{telephone}}]].",
          "Directeur de la publication : {{directeur}}."
        ]
      },
      {
        "h": "Hébergement",
        "p": [
          "Application, base de données et fichiers hébergés par Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Allemagne, téléphone +49 9831 5050, sur un serveur situé à Helsinki (Finlande), dans l’Union européenne."
        ]
      },
      {
        "h": "Services de paiement",
        "p": [
          "Les paiements, la garde des fonds et les versements aux intervenants sont assurés par Stripe Payments Europe, Limited, 1 Grand Canal Street Lower, Grand Canal Dock, Dublin, D02 H210, Irlande, et les sociétés de son groupe agréées pour les services de paiement. Fabrico n’est ni une banque ni un établissement de paiement."
        ]
      },
      {
        "h": "Signaler un contenu ou un comportement",
        "p": [
          "Un avis, une photo, un message ou un profil illicite peut être signalé à {{email}}, en français ou en anglais, en indiquant la page concernée et le motif. Cette adresse est aussi le point de contact des autorités et des utilisateurs au titre du règlement européen sur les services numériques.",
          "Nous examinons chaque signalement, informons son auteur de la suite donnée et expliquons à l’utilisateur concerné toute suppression ou suspension, qu’il peut contester à la même adresse."
        ]
      },
      {
        "h": "Médiation de la consommation",
        "p": [
          "En cas de litige, contactez d’abord {{email}}.[[ Sans solution, vous pouvez saisir gratuitement le médiateur de la consommation : {{mediateur}}.]]"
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
          "Fabrico est une place de marché en ligne éditée par [[{{nom_commercial}}, nom commercial de ]]{{societe}} (coordonnées complètes dans les Mentions légales). Elle met en relation des particuliers (les clients) avec des bricoleurs indépendants vérifiés (les intervenants) pour de petits travaux réalisés le jour même. Les présentes conditions s’appliquent à toute utilisation du service et à toute réservation.",
          "Deux contrats distincts sont conclus : le contrat de travaux, entre le client et l’intervenant, et le contrat de service de la plateforme (mise en relation, paiement protégé, messagerie, traitement des signalements), entre chaque utilisateur et Fabrico. Fabrico ne réalise pas les travaux.",
          "Le service est réservé aux personnes majeures.",
          "Fabrico ne fait aucune déclaration sociale pour le compte de ses utilisateurs, qui restent chacun responsables de leurs propres obligations."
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
          "Main-d’œuvre : au tarif horaire affiché avant la publication de la demande, décomptée au quart d’heure, avec un minimum d’une heure par intervention.",
          "Rémunération de Fabrico : des frais de service sont compris dans le prix payé par le client et une commission est retenue sur la somme versée à l’intervenant. Chacun voit le taux et le montant qui le concernent dans son espace, avant de s’engager : le client avant de publier puis avant d’accepter un devis, l’intervenant avant d’accepter une mission puis avant d’envoyer un devis.",
          "Matériel : le matériel nécessaire figure dans le devis ou dans un supplément, au prix coûtant et sans frais. Le client l’accepte avant qu’il soit facturé et peut demander le justificatif.",
          "[[{{regime_tva}}.]]"
        ]
      },
      {
        "h": "5. Réservation et paiement protégé",
        "p": [
          "Tout paiement passe par Fabrico, jamais directement entre le client et l’intervenant. L’intervenant charge Fabrico d’encaisser le prix en son nom : le client qui a payé Fabrico a payé l’intervenant. Publier une demande est gratuit et ne demande aucune carte.",
          [
            "Devis : sur place, l’intervenant indique le temps et le matériel nécessaires. Si le client l’accepte, le montant est réservé sur sa carte, sans être débité, et la carte est gardée par Stripe le temps de l’intervention. S’il refuse, il ne doit rien.",
            "Supplément : tout ajout de temps ou de matériel fait l’objet d’une nouvelle proposition, ajoutée et réservée seulement si le client l’accepte.",
            "Débit : la carte du client est débitée après les travaux, quand l’intervenant saisit le code remis par le client satisfait ou, sans signalement, 48 heures après la fin déclarée des travaux.",
            "Versement : l’intervenant est payé aussitôt après ce débit, commission déduite."
          ],
          "Si aucun intervenant n’accepte la demande dans les 4 heures, si l’intervenant n’a pas démarré dans les 24 heures suivant son acceptation, ou si aucun devis n’est accepté dans les 72 heures suivant son arrivée, la demande est annulée sans frais. Si une intervention dont le devis est accepté n’est pas déclarée terminée dans ces 72 heures, le client est invité à confirmer ou à signaler un problème sous 48 heures.",
          "Une réservation de carte expire au bout de quelques jours. Si l’examen d’un signalement dure plus de 6 jours après l’accord sur le devis, le montant est débité et gardé par Fabrico jusqu’à la décision. Le délai d’affichage d’une libération ou d’un remboursement dépend de la banque du client. Fabrico n’a jamais accès au numéro de carte."
        ]
      },
      {
        "h": "6. Confirmation, signalement et remboursement",
        "p": [
          "L’intervenant déclare la fin des travaux dans l’application. Le client dispose alors de 48 heures pour vérifier le travail et répondre : très bien, assez bon ou insatisfait.",
          "« Très bien » ou « Assez bon » vaut acceptation du travail et affiche un code à 4 chiffres. Le client le remet à l’intervenant, qui le saisit pour recevoir son versement ; cette réponse compte aussi comme avis. Sans signalement dans les 48 heures, le débit et le versement sont automatiques, même sans code. Le client est averti dans l’application.",
          "« Insatisfait » suspend aussitôt le paiement. Le client explique ce qui ne va pas (travail non fait ou mal fait, heures ou matériel inexacts, dégât). Notre équipe entend les deux parties et répond sous {{delai_litige}}.",
          [
            "Problème non établi : l’intervenant est payé en totalité.",
            "Problème partiel : le client ne paie qu’une partie du total et le versement à l’intervenant est réduit dans la même proportion.",
            "Travail non réalisé ou inutilisable : le client ne paie rien, frais de service compris. Une somme déjà débitée est remboursée."
          ],
          "Cette décision ne porte que sur les sommes réservées ou gardées par Fabrico. Elle ne prive personne de ses droits : le client conserve ses recours contre l’intervenant après le versement, et chacun peut saisir le médiateur ou le juge."
        ]
      },
      {
        "h": "7. Annulation et droit de rétractation",
        "p": [
          "Vous pouvez annuler gratuitement depuis l’application tant que vous n’avez pas accepté de devis. Ensuite, contactez-nous par la page Aide et contact pour annuler ; Fabrico ne facture pas de frais d’annulation.",
          "Vous disposez en principe d’un délai de rétractation de 14 jours. En réservant, vous demandez expressément que l’intervention ait lieu le jour même, avant la fin de ce délai.",
          "Une fois l’intervention entièrement réalisée, vous ne pouvez plus exercer ce droit (article L221-28 du Code de la consommation). Si vous vous rétractez pendant l’intervention, seule la partie déjà réalisée est due (article L221-25).",
          "Pour vous rétracter, écrivez à {{email}} avec ce modèle : « Je vous notifie ma rétractation du contrat portant sur l’intervention réservée le [date], au nom de [nom], à l’adresse [adresse]. Date et signature. »"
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
          "Le versement intervient par Stripe selon l’article 5 : main-d’œuvre facturée moins la commission de service Fabrico, plus la totalité du matériel. Il peut être réduit ou supprimé après un signalement fondé (article 6).",
          "Un compte est suspendu automatiquement si la note moyenne passe sous 4 sur 5, à partir de cinq avis reçus. L’intervenant peut contester cette suspension par la page Aide et contact.",
          "Fabrico peut bloquer un compte, suspendre une demande ou la supprimer en cas de doute sérieux, de fraude, de contenu illicite ou de manquement à ces conditions. La raison est envoyée par e-mail à la personne concernée. Elle peut répondre par la page Aide et contact, même sans accès à son compte, et une personne de l’équipe réexamine la décision. Fabrico prévient les intervenants au moins 15 jours avant une modification de ces conditions."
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
          "Pour le client, un paiement en dehors de la plateforme fait perdre toutes les protections du service : paiement après les travaux, traitement des signalements, avis vérifiés et points de fidélité.",
          "Pour l’intervenant, solliciter ou accepter un paiement en dehors de la plateforme pour un client rencontré via Fabrico est un manquement aux présentes conditions : il peut entraîner la suspension puis la fermeture du compte."
        ]
      },
      {
        "h": "14. Programme de fidélité",
        "p": [
          "Chaque intervention payée sur Fabrico rapporte au client 1 point par euro payé, hors matériel. Les points sont crédités quand le paiement est versé à l’intervenant.",
          "Dès 100 points, le client peut utiliser une réduction de 10 % sur la main-d’œuvre et les frais de service de sa prochaine intervention ; 100 points sont alors déduits. Le matériel n’est pas concerné. La réduction est prise en charge par Fabrico et ne modifie pas la somme versée à l’intervenant.",
          "Les points n’ont pas de valeur monétaire : ils ne sont ni remboursables, ni échangeables contre de l’argent, ni cessibles. Une intervention annulée ou remboursée en totalité ne rapporte pas de points, et les points utilisés sont rendus.",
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
          "Les présentes conditions sont soumises au droit français. En cas de litige, contactez d’abord {{email}}.[[ À défaut de solution, vous pouvez saisir gratuitement le médiateur de la consommation : {{mediateur}}.]]"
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
          "Vos données sont traitées par [[{{nom_commercial}}, nom commercial de ]]{{societe}}, {{siege}}. Pour toute question ou demande sur vos données : {{dpo}}."
        ]
      },
      {
        "h": "Données collectées",
        "p": [
          [
            "Compte : adresse e-mail, nom, mot de passe (enregistré sous forme illisible), type de compte.",
            "Demande d’intervention : adresse, position GPS de l’adresse, description et photos du problème.",
            "Intervenants : identité et coordonnées bancaires (vérifiées et conservées par Stripe), photos de réalisations, point de départ et zone d’intervention, disponibilité.",
            "Échanges : messages et photos envoyés dans la messagerie (numéros de téléphone, e-mails et coordonnées bancaires y sont masqués automatiquement), avis.",
            "Paiement : montants, dates, référence de transaction, remboursements. Votre numéro de carte est traité uniquement par Stripe.",
            "Notifications : identifiant technique de l’appareil si vous activez les alertes.",
            "Programme de fidélité : historique de vos points et des réductions utilisées.",
            "Signalements et messages au support : adresse e-mail, motif, réponse et décision, y compris le blocage d’un compte ou la suppression d’une demande."
          ],
          "Les données de compte, d’adresse et de paiement sont nécessaires au service : sans elles, une intervention ne peut pas être réservée. Les photos, les notifications et la position de votre appareil sont facultatives."
        ]
      },
      {
        "h": "Pourquoi et sur quelle base",
        "p": [
          [
            "Exécuter le service que vous demandez (mise en relation, paiement protégé, messagerie, remboursements) : contrat.",
            "Tenir la comptabilité et transmettre à l’administration fiscale les informations que la loi impose aux plateformes : obligation légale.",
            "Prévenir la fraude, assurer la sécurité et la qualité du service, y compris la suspension des comptes mal notés : intérêt légitime.",
            "Envoyer des notifications et utiliser votre position : consentement, retirable à tout moment dans les réglages de votre appareil."
          ],
          "Fabrico ne vend pas vos données et ne les utilise pas pour de la publicité."
        ]
      },
      {
        "h": "Décisions automatiques",
        "p": [
          "Deux règles s’appliquent automatiquement : un intervenant dont la note moyenne passe sous 4 sur 5, à partir de cinq avis, est suspendu ; un paiement sans signalement est versé après 48 heures. Vous pouvez demander qu’une personne réexamine votre situation, donner votre point de vue et contester la décision, en écrivant à {{dpo}}."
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
          "Vous pouvez accéder à vos données, les rectifier, les effacer, en limiter l’utilisation, vous y opposer, retirer un consentement ou les récupérer. Le téléchargement de vos données et la suppression du compte se font directement dans « Mon compte ». Pour le reste, écrivez à {{dpo}} : nous répondons sous un mois.",
          "Un compte lié à des interventions payées ne peut pas être effacé en entier, car la loi impose de garder les pièces comptables ; les autres données sont effacées sur demande.",
          "Vous pouvez aussi nous indiquer ce que deviendront vos données après votre décès.",
          "Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la CNIL, 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07 (cnil.fr)."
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
          "Les échanges sont chiffrés, les mots de passe ne sont lisibles par personne et des sauvegardes sont faites régulièrement. L’accès est limité par des règles strictes : chacun ne voit que ce qui concerne ses propres missions.",
          "En cas de violation de données présentant un risque pour vous, la CNIL est prévenue sous 72 heures et vous êtes informé si ce risque est élevé."
        ]
      }
    ]
  }
}
