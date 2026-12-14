from kokoro import KPipeline
import soundfile as sf

print("Loading Kokoro English TTS...")

pipeline = KPipeline(lang_code="a")

text = """
Welcome to VoxPrep. Today we are learning about Data Structures.
A data structure is a way of organizing and storing data efficiently.
"""

generator = pipeline(text, voice="af_heart", speed=1)

for i, (gs, ps, audio) in enumerate(generator):
    sf.write("AI_Model/tts_test.wav", audio, 24000)
    print("Audio generated successfully!")

print("Saved at AI_Model/tts_test.wav")
