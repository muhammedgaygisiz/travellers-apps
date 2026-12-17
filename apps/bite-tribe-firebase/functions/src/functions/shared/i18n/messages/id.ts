import { NotificationMessages } from '../notification-messages';

/** Indonesian copy. Informal "kamu", matching the app's locale files. */
export const id: NotificationMessages = {
  'common.someone': 'Seseorang',
  'emailVerification.subject': 'Verifikasi alamat email BiteTribe kamu',
  'emailVerification.body':
    'Verifikasi alamat emailmu agar akun BiteTribe kamu tetap aman dan kamu bisa menerima pesan penting tentang akunmu.',
  'emailVerification.linkLabel': 'Verifikasi alamat email',
  'visitSummary.subject': 'Kunjungan Anda ke {{restaurant}}',
  'visitSummary.heading': 'Yang Anda pesan',
  'visitSummary.intro':
    'Berikut ringkasan kunjungan Anda ke {{restaurant}} pada {{date}}.',
  'visitSummary.total': 'Total',
  'visitSummary.settled': 'Restoran menandai ini sebagai lunas.',
  'visitSummary.unsettled':
    'Restoran tidak mencatat pembayaran untuk kunjungan ini.',
  'visitSummary.footnote':
    'Ini ringkasan pesanan, bukan bukti pembayaran. Struk Anda diberikan oleh restoran.',
  'visitReminder.title': 'Enak?',
  'visitReminder.body':
    'Ubah hidangan semalam jadi Bite. Foto, penilaian, selesai.',
  'newBite.title': 'Bite baru',
  'newBite.body': '{{author}} baru saja membuat Bite baru',
  'newBite.bodyWithName': '{{author}} baru saja membuat Bite baru: {{bite}}',
  'newFollower.title': 'Pengikut baru!',
  'newFollower.body': '{{follower}} sekarang mengikutimu.',
  'followRequest.title': 'Permintaan mengikuti baru',
  'followRequest.body': '{{requester}} ingin mengikutimu.',
  'followRequestAccepted.title': 'Permintaan mengikuti diterima',
  'followRequestAccepted.body': '{{owner}} menerima permintaan mengikutimu.',
  'restaurantFollower.title': 'Pengikut baru',
  'restaurantFollower.body': '{{restaurant}} punya pengikut baru.',
  'dietaryLabelDisputed.title': 'Seorang pengunjung menyanggah label diet',
  'dietaryLabelDisputed.body':
    'Seorang pengunjung menyanggah label diet pada {{dish}} di {{restaurant}}.',
  'dietaryLabelRemoved.title': 'Label diet dihapus',
  'dietaryLabelRemoved.body':
    'Label diet pada {{dish}} di {{restaurant}} dihapus setelah laporan pengunjung.',
  'biteDietaryLabelDisputed.title': 'Pengunjung menyanggah label di Bite-mu',
  'biteDietaryLabelDisputed.body':
    'Pengunjung menyanggah label diet di Bite {{dish}} milikmu. Simpan atau hapus labelnya.',
  'biteTagged.title': 'Kamu ditandai di sebuah Bite',
  'biteTagged.body': '{{creator}} menandaimu di sebuah Bite: {{bite}}',
  'newLike.title': 'Suka baru untuk Bite-mu!',
  'newLike.body': '{{liker}} menyukai Bite-mu "{{bite}}".',
  'newReview.title': 'Ulasan baru untuk Bite-mu!',
  'newReview.body': '{{reviewer}} mengulas Bite-mu "{{bite}}".',
  'newReviewReply.title': 'Balasan baru untuk sebuah ulasan',
  'newReviewReply.body': '{{replier}} membalas ulasan untuk "{{bite}}".',
  'biteContentRefused.title': 'Bite kamu tidak lolos pemeriksaan konten kami',
  'biteContentRefused.bodyReverted':
    'Perubahanmu melanggar pedoman komunitas kami, jadi teks sebelumnya dipulihkan.',
  'biteContentRefused.bodyDeleted':
    'Bite barumu melanggar pedoman komunitas kami dan telah dihapus. Kamu bisa mempostingnya lagi dengan teks lain.',
  'weeklyBites.title': '🍽️ Bite minggu ini sudah ada 🤩',
  'weeklyBites.bodyOne': 'BiteTribe membagikan 1 Bite baru minggu lalu',
  'weeklyBites.bodyMany':
    'BiteTribe membagikan {{count}} Bite baru minggu lalu',
  'yearRecap.title': '{{year}}-mu dalam Bites sudah siap',
  'yearRecap.body': 'Lihat apa yang kamu makan, dan di mana',
  'leaderboard.title': 'Papan peringkat diperbarui',
  'leaderboard.enteredTop':
    'Kamu masuk {{limit}} besar di peringkat {{rank}} papan peringkat! 🎉',
  'leaderboard.droppedOut': 'Kamu keluar dari {{limit}} besar papan peringkat.',
  'leaderboard.climbed':
    'Kamu naik ke peringkat {{rank}} di papan peringkat! 🎉',
  'leaderboard.dropped': 'Kamu turun ke peringkat {{rank}} di papan peringkat.',
  'leaderboard.mostLikedEnteredTop':
    'Bite {{dish}} kamu masuk {{limit}} besar paling disukai di #{{rank}}! 🎉',
  'leaderboard.mostLikedDroppedOut':
    'Bite {{dish}} kamu keluar dari {{limit}} besar paling disukai.',
  'leaderboard.mostLikedClimbed':
    'Bite {{dish}} kamu naik ke #{{rank}} di daftar paling disukai! 🎉',
  'leaderboard.mostLikedDropped':
    'Bite {{dish}} kamu turun ke #{{rank}} di daftar paling disukai.',
  'weeklyAward.title': '🏆 Hasil minggu ini',
  'weeklyAward.bodyMostBites':
    'Selamat, kamu menutup minggu ini di #{{place}} papan peringkat!',
  'weeklyAward.bodyMostLiked':
    'Selamat, Bite kamu menutup minggu ini di #{{place}} daftar paling disukai!',
  'countryBadge.title': '🎉 Lencana negara baru!',
  'countryBadge.body': 'Selamat! Kamu membuka lencana {{country}}',
  'countryBadge.followerTitle': '🌍 Lencana negara baru',
  'countryBadge.followerBody': '{{user}} membuka lencana {{country}}',
  'newTableOrder.title': '🔔 Pesanan baru',
  'newTableOrder.body': 'Meja {{table}} baru saja memesan.',
  'newTableOrder.bodyWithoutTable': 'Sebuah meja baru saja memesan.',
  'newVersion.title': '🚀 Versi baru tersedia',
  'newVersion.bodyIos':
    'Versi baru BiteTribe sudah ada di App Store. Perbarui sekarang agar tidak ketinggalan.',
  'newVersion.bodyAndroid':
    'Versi baru BiteTribe sudah ada di Google Play. Perbarui sekarang agar tidak ketinggalan.',
  'newUserFollowUp.emailSubject': 'Hidangan dan foodie yang dipilih untukmu',
  'newUserFollowUp.emailIntro':
    'Selamat datang di BiteTribe! Berikut beberapa hidangan yang layak dicoba dan beberapa orang yang layak diikuti.',
  'newUserFollowUp.bitesHeading': 'Hidangan yang layak dicoba',
  'newUserFollowUp.peopleHeading': 'Foodie yang layak diikuti',
  'newUserFollowUp.openBite': 'Buka Bite',
  'newUserFollowUp.openProfile': 'Lihat profil',
  'newUserFollowUp.footer':
    'Kamu menerima email ini sekali saja karena kamu baru bergabung dengan BiteTribe.',
  'newUserFollowUp.unsubscribeLabel': 'Berhenti berlangganan email BiteTribe',
  'newUserWeekFollowUp.emailSubject': 'Yang baru di BiteTribe minggu ini',
  'newUserWeekFollowUp.emailIntro':
    'Sudah seminggu sejak kamu bergabung dengan BiteTribe. Berikut beberapa Bite baru yang layak dilihat.',
  'newUserWeekFollowUp.followingHeading': 'Baru dari orang yang kamu ikuti',
  'newUserWeekFollowUp.moreHeading': 'Hidangan lain yang layak dicoba',
  'newUserWeekFollowUp.footer':
    'Kamu menerima email ini sekali saja, seminggu setelah kamu bergabung dengan BiteTribe.',
  'newUserMonthFollowUp.emailSubject':
    'Yang kamu lewatkan di BiteTribe bulan ini',
  'newUserMonthFollowUp.emailIntro':
    'Sudah sebulan sejak kamu bergabung dengan BiteTribe. Berikut beberapa Bite dari beberapa minggu terakhir yang layak dilihat.',
  'newUserMonthFollowUp.followingHeading':
    'Bulan ini dari orang yang kamu ikuti',
  'newUserMonthFollowUp.moreHeading': 'Hidangan lain yang layak dicoba',
  'newUserMonthFollowUp.footer':
    'Kamu menerima email ini sekali saja, sebulan setelah kamu bergabung dengan BiteTribe.',
  'emailUnsubscribe.title': 'Berhenti berlangganan email BiteTribe',
  'emailUnsubscribe.confirm':
    'BiteTribe akan berhenti mengirimimu email seperti ini. Email akun, seperti email verifikasi, tetap akan dikirim.',
  'emailUnsubscribe.button': 'Berhenti berlangganan',
  'emailUnsubscribe.done':
    'Kamu sudah berhenti berlangganan. BiteTribe tidak akan mengirimimu email seperti ini lagi.',
  'emailUnsubscribe.invalid':
    'Tautan berhenti berlangganan ini sudah tidak berlaku.',
};
