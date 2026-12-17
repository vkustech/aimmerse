// Lifts the subject out of a photograph, on this Mac, with the system's own
// model. Reads "input<TAB>output[<TAB>x,y,w,h]" lines (an area in shares of the
// picture, from its top left: only what stands in it is lifted), writes a grey mask as PNG, answers
// "ok<TAB>share of the picture" or "no" for each line.
import Foundation
import Vision
import CoreImage

let context = CIContext()
setvbuf(stdout, nil, _IOLBF, 0)
while let line = readLine() {
  autoreleasepool {
    let parts = line.components(separatedBy: "\t")
    guard parts.count >= 2, let whole = CIImage(contentsOf: URL(fileURLWithPath: parts[0])) else { print("no"); return }
    let full = whole.extent
    var area = full
    if parts.count == 3 {
      let v = parts[2].split(separator: ",").compactMap { Double($0) }
      guard v.count == 4 else { print("no"); return }
      let mx = v[2] * 0.06, my = v[3] * 0.06
      area = CGRect(x: full.minX + (v[0] - mx) * full.width, y: full.minY + (1 - v[1] - v[3] - my) * full.height,
                    width: (v[2] + 2 * mx) * full.width, height: (v[3] + 2 * my) * full.height).intersection(full).integral
      guard area.width > 40, area.height > 40 else { print("no"); return }
    }
    let image = whole.cropped(to: area).transformed(by: CGAffineTransform(translationX: -area.minX, y: -area.minY))
    let handler = VNImageRequestHandler(ciImage: image)
    let request = VNGenerateForegroundInstanceMaskRequest()
    do {
      try handler.perform([request])
      guard let found = request.results?.first, !found.allInstances.isEmpty else { print("no"); return }
      let buffer = try found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler)
      let mask = CIImage(cvPixelBuffer: buffer)
      let mean = mask.applyingFilter("CIAreaAverage", parameters: [kCIInputExtentKey: CIVector(cgRect: mask.extent)])
      var pixel = [Float](repeating: 0, count: 4)
      context.render(mean, toBitmap: &pixel, rowBytes: 16, bounds: CGRect(x: 0, y: 0, width: 1, height: 1), format: .RGBAf, colorSpace: nil)
      let grey = CGColorSpace(name: CGColorSpace.linearGray)!
      let placed = mask.transformed(by: CGAffineTransform(translationX: area.minX, y: area.minY)).composited(over: CIImage(color: .black).cropped(to: full)).cropped(to: full)
      try context.writePNGRepresentation(of: placed, to: URL(fileURLWithPath: parts[1]), format: .L8, colorSpace: grey)
      print("ok\t\(pixel[0])")
    } catch { print("no") }
  }
}
