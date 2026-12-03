# Lokales Expo-Modul der FB4-App (Capability `semester-ticket`, design.md des
# Changes `semesterticket`, Entscheidung 2). Keine Fremdabhängigkeit außer
# ExpoModulesCore; das Rendern übernimmt PDFKit aus dem Betriebssystem.
Pod::Spec.new do |s|
  s.name           = 'TicketPdf'
  s.version        = '1.0.0'
  s.summary        = 'Renders the first page of a ticket PDF to a PNG file.'
  s.description    = 'Renders the first page of a ticket PDF to a PNG file using PDFKit.'
  s.license        = 'MIT'
  s.author         = 'FSR FB4'
  s.homepage       = 'https://fsrfb4.de'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'PDFKit', 'UIKit'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
