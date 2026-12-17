import { NotificationMessages } from '../notification-messages';

/** German copy. Informal "du", matching the app's locale files. */
export const de: NotificationMessages = {
  'common.someone': 'Jemand',
  'emailVerification.subject': 'Bestätige deine BiteTribe-E-Mail-Adresse',
  'emailVerification.body':
    'Bitte bestätige deine E-Mail-Adresse, damit dein BiteTribe-Konto sicher bleibt und du wichtige Nachrichten zu deinem Konto erhältst.',
  'emailVerification.linkLabel': 'E-Mail-Adresse bestätigen',
  'visitSummary.subject': 'Dein Besuch bei {{restaurant}}',
  'visitSummary.heading': 'Was du bestellt hast',
  'visitSummary.intro':
    'Hier ist eine Zusammenfassung deines Besuchs bei {{restaurant}} am {{date}}.',
  'visitSummary.total': 'Gesamt',
  'visitSummary.settled': 'Das Restaurant hat dies als bezahlt markiert.',
  'visitSummary.unsettled':
    'Das Restaurant hat für diesen Besuch keine Zahlung erfasst.',
  'visitSummary.footnote':
    'Dies ist eine Zusammenfassung des Bestellten, keine Rechnung. Deinen Beleg bekommst du vom Restaurant.',
  'visitReminder.title': 'War es gut?',
  'visitReminder.body':
    'Mach aus dem Gericht von gestern Abend einen Bite. Foto, Bewertung, fertig.',
  'newBite.title': 'Neuer Bite',
  'newBite.body': '{{author}} hat gerade einen neuen Bite erstellt',
  'newBite.bodyWithName':
    '{{author}} hat gerade einen neuen Bite erstellt: {{bite}}',
  'newFollower.title': 'Dir folgt jemand Neues!',
  'newFollower.body': '{{follower}} folgt dir jetzt.',
  'followRequest.title': 'Neue Folgeanfrage',
  'followRequest.body': '{{requester}} möchte dir folgen.',
  'followRequestAccepted.title': 'Folgeanfrage angenommen',
  'followRequestAccepted.body': '{{owner}} hat deine Folgeanfrage angenommen.',
  'restaurantFollower.title': 'Neuer Follower',
  'restaurantFollower.body': '{{restaurant}} hat einen neuen Follower.',
  'dietaryLabelDisputed.title': 'Ein Gast widerspricht einem Ernährungslabel',
  'dietaryLabelDisputed.body':
    'Ein Gast widerspricht einem Ernährungslabel bei {{dish}} in {{restaurant}}.',
  'dietaryLabelRemoved.title': 'Ernährungslabel entfernt',
  'dietaryLabelRemoved.body':
    'Ein Ernährungslabel bei {{dish}} in {{restaurant}} wurde nach Meldungen von Gästen entfernt.',
  'biteDietaryLabelDisputed.title': 'Gäste bestreiten ein Label deines Bites',
  'biteDietaryLabelDisputed.body':
    'Gäste bestreiten ein Ernährungslabel auf deinem Bite {{dish}}. Behalte oder entferne es.',
  'biteTagged.title': 'Du wurdest in einem Bite markiert',
  'biteTagged.body': '{{creator}} hat dich in einem Bite markiert: {{bite}}',
  'newLike.title': 'Neues Like für deinen Bite!',
  'newLike.body': '{{liker}} gefällt dein Bite „{{bite}}“.',
  'newReview.title': 'Neue Bewertung für deinen Bite!',
  'newReview.body': '{{reviewer}} hat deinen Bite „{{bite}}“ bewertet.',
  'newReviewReply.title': 'Neue Antwort auf eine Bewertung',
  'newReviewReply.body':
    '{{replier}} hat auf eine Bewertung von „{{bite}}“ geantwortet.',
  'biteContentRefused.title':
    'Dein Bite hat unsere Inhaltsprüfung nicht bestanden',
  'biteContentRefused.bodyReverted':
    'Deine Änderung verstößt gegen unsere Community-Richtlinien, daher wurde der vorherige Text wiederhergestellt.',
  'biteContentRefused.bodyDeleted':
    'Dein neuer Bite verstößt gegen unsere Community-Richtlinien und wurde entfernt. Du kannst ihn mit anderem Text erneut posten.',
  'weeklyBites.title': '🍽️ Die Bites der Woche sind da 🤩',
  'weeklyBites.bodyOne': 'In BiteTribe wurde letzte Woche 1 neuer Bite geteilt',
  'weeklyBites.bodyMany':
    'In BiteTribe wurden letzte Woche {{count}} neue Bites geteilt',
  'yearRecap.title': 'Dein {{year}} in Bites ist da',
  'yearRecap.body': 'Sieh, was du gegessen hast, und wo',
  'leaderboard.title': 'Bestenliste aktualisiert',
  'leaderboard.enteredTop':
    'Du bist auf Platz {{rank}} in die Top {{limit}} der Bestenliste eingestiegen! 🎉',
  'leaderboard.droppedOut':
    'Du bist aus den Top {{limit}} der Bestenliste gefallen.',
  'leaderboard.climbed':
    'Du bist auf Platz {{rank}} der Bestenliste geklettert! 🎉',
  'leaderboard.dropped': 'Du bist auf Platz {{rank}} der Bestenliste gefallen.',
  'leaderboard.mostLikedEnteredTop':
    'Dein Bite {{dish}} ist auf Platz {{rank}} in die Top {{limit}} der meistgelikten eingestiegen! 🎉',
  'leaderboard.mostLikedDroppedOut':
    'Dein Bite {{dish}} ist aus den Top {{limit}} der meistgelikten gefallen.',
  'leaderboard.mostLikedClimbed':
    'Dein Bite {{dish}} ist auf Platz {{rank}} der meistgelikten gestiegen! 🎉',
  'leaderboard.mostLikedDropped':
    'Dein Bite {{dish}} ist auf Platz {{rank}} der meistgelikten gefallen.',
  'weeklyAward.title': '🏆 Wochenergebnis',
  'weeklyAward.bodyMostBites':
    'Glückwunsch, du hast die Woche auf Platz {{place}} der Bestenliste beendet!',
  'weeklyAward.bodyMostLiked':
    'Glückwunsch, dein Bite hat die Woche auf Platz {{place}} der meistgelikten beendet!',
  'countryBadge.title': '🎉 Neues Länder-Badge!',
  'countryBadge.body':
    'Glückwunsch! Du hast das Badge für {{country}} freigeschaltet',
  'countryBadge.followerTitle': '🌍 Neues Länder-Badge',
  'countryBadge.followerBody':
    '{{user}} hat das Badge für {{country}} freigeschaltet',
  'newTableOrder.title': '🔔 Neue Bestellung',
  'newTableOrder.body': 'Tisch {{table}} hat gerade bestellt.',
  'newTableOrder.bodyWithoutTable': 'Ein Tisch hat gerade bestellt.',
  'newVersion.title': '🚀 Neue Version verfügbar',
  'newVersion.bodyIos':
    'Eine neue BiteTribe-Version ist im App Store bereit. Jetzt aktualisieren und nichts verpassen.',
  'newVersion.bodyAndroid':
    'Eine neue BiteTribe-Version ist bei Google Play bereit. Jetzt aktualisieren und nichts verpassen.',
  'newUserFollowUp.emailSubject': 'Gerichte und Foodies für dich ausgewählt',
  'newUserFollowUp.emailIntro':
    'Willkommen bei BiteTribe! Hier sind ein paar Gerichte, die du probieren solltest, und ein paar Leute, denen sich das Folgen lohnt.',
  'newUserFollowUp.bitesHeading': 'Gerichte, die du probieren solltest',
  'newUserFollowUp.peopleHeading': 'Foodies, denen sich das Folgen lohnt',
  'newUserFollowUp.openBite': 'Bite öffnen',
  'newUserFollowUp.openProfile': 'Profil ansehen',
  'newUserFollowUp.footer':
    'Du erhältst diese E-Mail einmalig, weil du BiteTribe gerade beigetreten bist.',
  'newUserFollowUp.unsubscribeLabel': 'BiteTribe-E-Mails abbestellen',
  'newUserWeekFollowUp.emailSubject':
    'Was es diese Woche Neues auf BiteTribe gibt',
  'newUserWeekFollowUp.emailIntro':
    'Vor einer Woche bist du BiteTribe beigetreten. Hier sind ein paar neue Bites, die sich lohnen.',
  'newUserWeekFollowUp.followingHeading': 'Neu von Leuten, denen du folgst',
  'newUserWeekFollowUp.moreHeading':
    'Weitere Gerichte, die du probieren solltest',
  'newUserWeekFollowUp.footer':
    'Du erhältst diese E-Mail einmalig, eine Woche nachdem du BiteTribe beigetreten bist.',
  'newUserMonthFollowUp.emailSubject':
    'Was du diesen Monat auf BiteTribe verpasst hast',
  'newUserMonthFollowUp.emailIntro':
    'Vor einem Monat bist du BiteTribe beigetreten. Hier sind ein paar Bites der letzten Wochen, die sich lohnen.',
  'newUserMonthFollowUp.followingHeading':
    'Diesen Monat von Leuten, denen du folgst',
  'newUserMonthFollowUp.moreHeading':
    'Weitere Gerichte, die du probieren solltest',
  'newUserMonthFollowUp.footer':
    'Du erhältst diese E-Mail einmalig, einen Monat nachdem du BiteTribe beigetreten bist.',
  'emailUnsubscribe.title': 'BiteTribe-E-Mails abbestellen',
  'emailUnsubscribe.confirm':
    'BiteTribe schickt dir keine E-Mails wie diese mehr. Konto-E-Mails, etwa zur Bestätigung, kommen weiterhin an.',
  'emailUnsubscribe.button': 'Abbestellen',
  'emailUnsubscribe.done':
    'Du hast dich abgemeldet. BiteTribe schickt dir keine E-Mails wie diese mehr.',
  'emailUnsubscribe.invalid': 'Dieser Abmeldelink ist nicht mehr gültig.',
};
