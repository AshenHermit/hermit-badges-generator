ffmpeg -framerate 24 -i "./tmp/frames/frame%04d.png" -vf "palettegen=reserve_transparent=1" "./tmp/palette.png"
ffmpeg -framerate 24 -i "./tmp/frames/frame%04d.png" -i "./tmp/palette.png" -filter_complex "paletteuse=alpha_threshold=128:dither=none" frame.gif
ffmpeg -framerate 24 -i "./tmp/frames/frame%04d.png" -i "./tmp/palette.png" -filter_complex "[0:v]crop=iw/2:ih:0:0[left];[left][1:v]paletteuse=alpha_threshold=128:dither=none" frame_left.gif
ffmpeg -framerate 24 -i "./tmp/frames/frame%04d.png" -i "./tmp/palette.png" -filter_complex "[0:v]crop=iw/2:ih:iw/2:0[right];[right][1:v]paletteuse=alpha_threshold=128:dither=none" frame_right.gif
