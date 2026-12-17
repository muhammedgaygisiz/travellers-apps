import { NotificationMessages } from '../notification-messages';

/** Portuguese copy. Informal "tu", matching the app's locale files. */
export const pt: NotificationMessages = {
  'common.someone': 'Alguém',
  'emailVerification.subject': 'Confirma o teu endereço de e-mail BiteTribe',
  'emailVerification.body':
    'Confirma o teu endereço de e-mail para que a tua conta BiteTribe se mantenha segura e possas receber mensagens importantes sobre ela.',
  'emailVerification.linkLabel': 'Confirmar endereço de e-mail',
  'visitSummary.subject': 'A tua visita ao {{restaurant}}',
  'visitSummary.heading': 'O que pediste',
  'visitSummary.intro':
    'Aqui está um resumo da tua visita ao {{restaurant}} em {{date}}.',
  'visitSummary.total': 'Total',
  'visitSummary.settled': 'O restaurante marcou isto como pago.',
  'visitSummary.unsettled':
    'O restaurante não registou nenhum pagamento para esta visita.',
  'visitSummary.footnote':
    'Este é um resumo do que foi pedido, não um recibo. O recibo é dado pelo restaurante.',
  'visitReminder.title': 'Estava bom?',
  'visitReminder.body':
    'Transforma o prato de ontem à noite num Bite. Foto, avaliação, pronto.',
  'newBite.title': 'Novo Bite',
  'newBite.body': '{{author}} acabou de criar um novo Bite',
  'newBite.bodyWithName': '{{author}} acabou de criar um novo Bite: {{bite}}',
  'newFollower.title': 'Alguém começou a seguir-te!',
  'newFollower.body': '{{follower}} começou a seguir-te.',
  'followRequest.title': 'Novo pedido para seguir',
  'followRequest.body': '{{requester}} pediu para te seguir.',
  'followRequestAccepted.title': 'Pedido para seguir aceite',
  'followRequestAccepted.body': '{{owner}} aceitou o teu pedido para seguir.',
  'restaurantFollower.title': 'Novo seguidor',
  'restaurantFollower.body': '{{restaurant}} tem um novo seguidor.',
  'dietaryLabelDisputed.title': 'Um cliente contesta um rótulo alimentar',
  'dietaryLabelDisputed.body':
    'Um cliente contesta um rótulo alimentar em {{dish}} no {{restaurant}}.',
  'dietaryLabelRemoved.title': 'Rótulo alimentar removido',
  'dietaryLabelRemoved.body':
    'Um rótulo alimentar em {{dish}} no {{restaurant}} foi removido após relatos de clientes.',
  'biteDietaryLabelDisputed.title': 'Clientes contestam um rótulo do teu Bite',
  'biteDietaryLabelDisputed.body':
    'Clientes contestam um rótulo alimentar do teu Bite {{dish}}. Mantém-no ou remove-o.',
  'biteTagged.title': 'Identificaram-te num Bite',
  'biteTagged.body': '{{creator}} identificou-te num Bite: {{bite}}',
  'newLike.title': 'Nova curtida no teu Bite!',
  'newLike.body': '{{liker}} curtiu o teu Bite «{{bite}}».',
  'newReview.title': 'Nova avaliação no teu Bite!',
  'newReview.body': '{{reviewer}} avaliou o teu Bite «{{bite}}».',
  'newReviewReply.title': 'Nova resposta a uma avaliação',
  'newReviewReply.body': '{{replier}} respondeu a uma avaliação de «{{bite}}».',
  'biteContentRefused.title':
    'O teu Bite não passou na nossa verificação de conteúdo',
  'biteContentRefused.bodyReverted':
    'A tua alteração viola as nossas regras da comunidade, por isso o texto anterior foi reposto.',
  'biteContentRefused.bodyDeleted':
    'O teu novo Bite viola as nossas regras da comunidade e foi removido. Podes publicá-lo de novo com outro texto.',
  'weeklyBites.title': '🍽️ Os Bites da semana chegaram 🤩',
  'weeklyBites.bodyOne': 'A BiteTribe partilhou 1 novo Bite na semana passada',
  'weeklyBites.bodyMany':
    'A BiteTribe partilhou {{count}} novos Bites na semana passada',
  'yearRecap.title': 'O teu {{year}} em Bites está pronto',
  'yearRecap.body': 'Vê o que comeste, e onde',
  'leaderboard.title': 'Classificação atualizada',
  'leaderboard.enteredTop':
    'Entraste no top {{limit}} na posição {{rank}} da classificação! 🎉',
  'leaderboard.droppedOut': 'Saíste do top {{limit}} da classificação.',
  'leaderboard.climbed': 'Subiste para a posição {{rank}} da classificação! 🎉',
  'leaderboard.dropped': 'Desceste para a posição {{rank}} da classificação.',
  'leaderboard.mostLikedEnteredTop':
    'Seu Bite {{dish}} entrou no top {{limit}} dos mais curtidos em #{{rank}}! 🎉',
  'leaderboard.mostLikedDroppedOut':
    'Seu Bite {{dish}} saiu do top {{limit}} dos mais curtidos.',
  'leaderboard.mostLikedClimbed':
    'Seu Bite {{dish}} subiu para #{{rank}} entre os mais curtidos! 🎉',
  'leaderboard.mostLikedDropped':
    'Seu Bite {{dish}} caiu para #{{rank}} entre os mais curtidos.',
  'weeklyAward.title': '🏆 Resultados da semana',
  'weeklyAward.bodyMostBites':
    'Parabéns, você terminou a semana em #{{place}} no ranking!',
  'weeklyAward.bodyMostLiked':
    'Parabéns, seu Bite terminou a semana em #{{place}} entre os mais curtidos!',
  'countryBadge.title': '🎉 Novo emblema de país!',
  'countryBadge.body': 'Parabéns! Desbloqueaste o emblema de {{country}}',
  'countryBadge.followerTitle': '🌍 Novo emblema de país',
  'countryBadge.followerBody': '{{user}} desbloqueou o emblema de {{country}}',
  'newTableOrder.title': '🔔 Novo pedido',
  'newTableOrder.body': 'A mesa {{table}} acabou de pedir.',
  'newTableOrder.bodyWithoutTable': 'Uma mesa acabou de pedir.',
  'newVersion.title': '🚀 Nova versão disponível',
  'newVersion.bodyIos':
    'Já está disponível uma nova versão do BiteTribe na App Store. Atualiza agora para não perderes nada.',
  'newVersion.bodyAndroid':
    'Já está disponível uma nova versão do BiteTribe no Google Play. Atualiza agora para não perderes nada.',
  'newUserFollowUp.emailSubject': 'Pratos e foodies escolhidos para você',
  'newUserFollowUp.emailIntro':
    'Boas-vindas ao BiteTribe! Aqui estão alguns pratos que valem a pena provar e algumas pessoas que valem a pena seguir.',
  'newUserFollowUp.bitesHeading': 'Pratos que valem a pena provar',
  'newUserFollowUp.peopleHeading': 'Foodies que valem a pena seguir',
  'newUserFollowUp.openBite': 'Abrir Bite',
  'newUserFollowUp.openProfile': 'Ver perfil',
  'newUserFollowUp.footer':
    'Você recebe este e-mail uma única vez, porque acabou de entrar no BiteTribe.',
  'newUserFollowUp.unsubscribeLabel':
    'Cancelar inscrição nos e-mails do BiteTribe',
  'newUserWeekFollowUp.emailSubject': 'Novidades da semana no BiteTribe',
  'newUserWeekFollowUp.emailIntro':
    'Faz uma semana que você entrou no BiteTribe. Aqui estão alguns Bites novos que valem a pena ver.',
  'newUserWeekFollowUp.followingHeading': 'Novidades de quem você segue',
  'newUserWeekFollowUp.moreHeading': 'Mais pratos que valem a pena provar',
  'newUserWeekFollowUp.footer':
    'Você recebe este e-mail uma única vez, uma semana depois de entrar no BiteTribe.',
  'newUserMonthFollowUp.emailSubject':
    'O que você perdeu este mês no BiteTribe',
  'newUserMonthFollowUp.emailIntro':
    'Faz um mês que você entrou no BiteTribe. Aqui estão alguns Bites das últimas semanas que valem a pena ver.',
  'newUserMonthFollowUp.followingHeading': 'Este mês, de quem você segue',
  'newUserMonthFollowUp.moreHeading': 'Mais pratos que valem a pena provar',
  'newUserMonthFollowUp.footer':
    'Você recebe este e-mail uma única vez, um mês depois de entrar no BiteTribe.',
  'emailUnsubscribe.title': 'Cancelar inscrição nos e-mails do BiteTribe',
  'emailUnsubscribe.confirm':
    'O BiteTribe deixará de enviar e-mails como este. E-mails da sua conta, como o de verificação, continuarão chegando.',
  'emailUnsubscribe.button': 'Cancelar inscrição',
  'emailUnsubscribe.done':
    'Inscrição cancelada. O BiteTribe não enviará mais e-mails como este.',
  'emailUnsubscribe.invalid': 'Este link de cancelamento não é mais válido.',
};
