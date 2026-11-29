import Cocoa

let size = NSSize(width: 1024, height: 1024)
let image = NSImage(size: size)
image.lockFocus()
NSColor(calibratedRed: 0.035, green: 0.10, blue: 0.14, alpha: 1).setFill()
NSBezierPath(roundedRect: NSRect(x: 38, y: 38, width: 948, height: 948), xRadius: 200, yRadius: 200).fill()
let path = NSBezierPath()
path.move(to: NSPoint(x: 238, y: 630))
path.line(to: NSPoint(x: 512, y: 790))
path.line(to: NSPoint(x: 786, y: 630))
path.line(to: NSPoint(x: 786, y: 320))
path.line(to: NSPoint(x: 512, y: 160))
path.line(to: NSPoint(x: 238, y: 320))
path.close()
NSColor(calibratedRed: 0.20, green: 0.72, blue: 0.78, alpha: 1).setFill()
path.fill()
let edges = NSBezierPath()
edges.move(to: NSPoint(x: 238, y: 630))
edges.line(to: NSPoint(x: 512, y: 470))
edges.line(to: NSPoint(x: 786, y: 630))
edges.move(to: NSPoint(x: 512, y: 470))
edges.line(to: NSPoint(x: 512, y: 160))
edges.lineWidth = 18
NSColor(calibratedRed: 0.04, green: 0.27, blue: 0.33, alpha: 1).setStroke()
edges.stroke()
let text: NSString = "P"
text.draw(at: NSPoint(x: 333, y: 295), withAttributes: [
    .font: NSFont.systemFont(ofSize: 200, weight: .bold),
    .foregroundColor: NSColor(calibratedWhite: 0.97, alpha: 1)
])
image.unlockFocus()
let bitmap = NSBitmapImageRep(data: image.tiffRepresentation!)!
try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
