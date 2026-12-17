import { NotificationMessages } from '../notification-messages';

/** Italian copy. Informal "tu", matching the app's locale files. */
export const it: NotificationMessages = {
  'common.someone': 'Qualcuno',
  'emailVerification.subject': 'Conferma il tuo indirizzo e-mail BiteTribe',
  'emailVerification.body':
    'Conferma il tuo indirizzo e-mail per mantenere sicuro il tuo account BiteTribe e ricevere i messaggi importanti che lo riguardano.',
  'emailVerification.linkLabel': 'Conferma indirizzo e-mail',
  'visitSummary.subject': 'La tua visita da {{restaurant}}',
  'visitSummary.heading': 'Cosa hai ordinato',
  'visitSummary.intro':
    'Ecco un riepilogo della tua visita da {{restaurant}} il {{date}}.',
  'visitSummary.total': 'Totale',
  'visitSummary.settled': 'Il ristorante ha segnato questo come pagato.',
  'visitSummary.unsettled':
    'Il ristorante non ha registrato alcun pagamento per questa visita.',
  'visitSummary.footnote':
    'Questo è un riepilogo di ciò che è stato ordinato, non una ricevuta. La ricevuta te la dà il ristorante.',
  'visitReminder.title': 'Era buono?',
  'visitReminder.body':
    'Trasforma il piatto di ieri sera in un Bite. Foto, voto, fatto.',
  'newBite.title': 'Nuovo Bite',
  'newBite.body': '{{author}} ha appena creato un nuovo Bite',
  'newBite.bodyWithName': '{{author}} ha appena creato un nuovo Bite: {{bite}}',
  'newFollower.title': 'Nuovo follower!',
  'newFollower.body': '{{follower}} ha iniziato a seguirti.',
  'followRequest.title': 'Nuova richiesta di follow',
  'followRequest.body': '{{requester}} vuole seguirti.',
  'followRequestAccepted.title': 'Richiesta di follow accettata',
  'followRequestAccepted.body':
    '{{owner}} ha accettato la tua richiesta di follow.',
  'restaurantFollower.title': 'Nuovo follower',
  'restaurantFollower.body': '{{restaurant}} ha un nuovo follower.',
  'dietaryLabelDisputed.title': "Un cliente contesta un'etichetta alimentare",
  'dietaryLabelDisputed.body':
    "Un cliente contesta un'etichetta alimentare su {{dish}} da {{restaurant}}.",
  'dietaryLabelRemoved.title': 'Etichetta alimentare rimossa',
  'dietaryLabelRemoved.body':
    "Un'etichetta alimentare su {{dish}} da {{restaurant}} è stata rimossa dopo le segnalazioni dei clienti.",
  'biteDietaryLabelDisputed.title':
    "I clienti contestano un'etichetta del tuo Bite",
  'biteDietaryLabelDisputed.body':
    "I clienti contestano un'etichetta alimentare del tuo Bite {{dish}}. Tienila o rimuovila.",
  'biteTagged.title': 'Hai un nuovo tag in un Bite',
  'biteTagged.body': '{{creator}} ha aggiunto il tuo nome a un Bite: {{bite}}',
  'newLike.title': 'Nuovo like sul tuo Bite!',
  'newLike.body': 'A {{liker}} piace il tuo Bite «{{bite}}».',
  'newReview.title': 'Nuova recensione sul tuo Bite!',
  'newReview.body': '{{reviewer}} ha recensito il tuo Bite «{{bite}}».',
  'newReviewReply.title': 'Nuova risposta a una recensione',
  'newReviewReply.body':
    '{{replier}} ha risposto a una recensione di «{{bite}}».',
  'biteContentRefused.title':
    'Il tuo Bite non ha superato il nostro controllo dei contenuti',
  'biteContentRefused.bodyReverted':
    'La tua modifica viola le linee guida della community, quindi è stato ripristinato il testo precedente.',
  'biteContentRefused.bodyDeleted':
    'Il tuo nuovo Bite viola le linee guida della community ed è stato rimosso. Puoi pubblicarlo di nuovo con un testo diverso.',
  'weeklyBites.title': '🍽️ I Bites della settimana sono arrivati 🤩',
  'weeklyBites.bodyOne':
    'La BiteTribe ha condiviso 1 nuovo Bite la scorsa settimana',
  'weeklyBites.bodyMany':
    'La BiteTribe ha condiviso {{count}} nuovi Bites la scorsa settimana',
  'yearRecap.title': 'Il tuo {{year}} in Bites è pronto',
  'yearRecap.body': 'Guarda cosa hai mangiato e dove',
  'leaderboard.title': 'Classifica aggiornata',
  'leaderboard.enteredTop':
    'Hai raggiunto la top {{limit}}, in posizione {{rank}} della classifica! 🎉',
  'leaderboard.droppedOut': 'Non sei più nella top {{limit}} della classifica.',
  'leaderboard.climbed':
    'Hai raggiunto la posizione {{rank}} della classifica! 🎉',
  'leaderboard.dropped': 'Ora sei in posizione {{rank}} della classifica.',
  'leaderboard.mostLikedEnteredTop':
    'Il tuo Bite {{dish}} è entrato nella top {{limit}} dei più apprezzati al #{{rank}}! 🎉',
  'leaderboard.mostLikedDroppedOut':
    'Il tuo Bite {{dish}} è uscito dalla top {{limit}} dei più apprezzati.',
  'leaderboard.mostLikedClimbed':
    'Il tuo Bite {{dish}} è salito al #{{rank}} dei più apprezzati! 🎉',
  'leaderboard.mostLikedDropped':
    'Il tuo Bite {{dish}} è sceso al #{{rank}} dei più apprezzati.',
  'weeklyAward.title': '🏆 Risultati della settimana',
  'weeklyAward.bodyMostBites':
    'Complimenti, hai chiuso la settimana al #{{place}} della classifica!',
  'weeklyAward.bodyMostLiked':
    'Complimenti, il tuo Bite ha chiuso la settimana al #{{place}} dei più apprezzati!',
  'countryBadge.title': '🎉 Nuovo badge Paese!',
  'countryBadge.body': 'Complimenti! Hai sbloccato il badge di {{country}}',
  'countryBadge.followerTitle': '🌍 Nuovo badge Paese',
  'countryBadge.followerBody': '{{user}} ha sbloccato il badge di {{country}}',
  'newTableOrder.title': '🔔 Nuovo ordine',
  'newTableOrder.body': 'Il tavolo {{table}} ha appena ordinato.',
  'newTableOrder.bodyWithoutTable': 'Un tavolo ha appena ordinato.',
  'newVersion.title': '🚀 Nuova versione disponibile',
  'newVersion.bodyIos':
    'La nuova versione di BiteTribe è nell’App Store. Aggiorna ora per non perderti nulla.',
  'newVersion.bodyAndroid':
    'La nuova versione di BiteTribe è su Google Play. Aggiorna ora per non perderti nulla.',
  'newUserFollowUp.emailSubject': 'Piatti e foodie scelti per te',
  'newUserFollowUp.emailIntro':
    'Ti diamo il benvenuto su BiteTribe! Ecco alcuni piatti da provare e alcune persone da seguire.',
  'newUserFollowUp.bitesHeading': 'Piatti da provare',
  'newUserFollowUp.peopleHeading': 'Foodie da seguire',
  'newUserFollowUp.openBite': 'Apri il Bite',
  'newUserFollowUp.openProfile': 'Vedi profilo',
  'newUserFollowUp.footer':
    'Ricevi questa email una sola volta, perché hai appena creato un account BiteTribe.',
  'newUserFollowUp.unsubscribeLabel':
    'Annulla l’iscrizione alle email di BiteTribe',
  'newUserWeekFollowUp.emailSubject': 'Le novità della settimana su BiteTribe',
  'newUserWeekFollowUp.emailIntro':
    'È passata una settimana da quando hai creato un account BiteTribe. Ecco alcuni nuovi Bite da vedere.',
  'newUserWeekFollowUp.followingHeading': 'Novità dalle persone che segui',
  'newUserWeekFollowUp.moreHeading': 'Altri piatti da provare',
  'newUserWeekFollowUp.footer':
    'Ricevi questa email una sola volta, una settimana dopo aver creato un account BiteTribe.',
  'newUserMonthFollowUp.emailSubject':
    'Cosa ti sei perso questo mese su BiteTribe',
  'newUserMonthFollowUp.emailIntro':
    'È passato un mese da quando hai creato un account BiteTribe. Ecco alcuni Bite delle ultime settimane da vedere.',
  'newUserMonthFollowUp.followingHeading':
    'Questo mese dalle persone che segui',
  'newUserMonthFollowUp.moreHeading': 'Altri piatti da provare',
  'newUserMonthFollowUp.footer':
    'Ricevi questa email una sola volta, un mese dopo aver creato un account BiteTribe.',
  'emailUnsubscribe.title': 'Annulla l’iscrizione alle email di BiteTribe',
  'emailUnsubscribe.confirm':
    'BiteTribe non ti invierà più email come questa. Le email del tuo account, come quella di verifica, continueranno ad arrivare.',
  'emailUnsubscribe.button': 'Annulla iscrizione',
  'emailUnsubscribe.done':
    'Iscrizione annullata. BiteTribe non ti invierà più email come questa.',
  'emailUnsubscribe.invalid': 'Questo link di annullamento non è più valido.',
};
